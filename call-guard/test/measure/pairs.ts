// The machine eye of docs/COMPLETION-CRITERIA-V7.md, criterion 16: two situations of the table (criterion 13) on top of each other, drawn at random, on any request of the start path.
// A story: a request is pressed while the first situation holds; the second comes into the same press, or right after it before anything is settled. Then the wallet, the disk and the
// net are well again and the person does what the sentences say. What has to hold is what every cell checks (test/situations.x.ts): nothing in effect twice, "not sent" sent nothing,
// "done" is in a block, every answer has its sentence, and the request ends in effect once with its state on the device.
//   node test/measure/pairs.ts [--stories 400] [--seed 1] [--first 0] [--node: the start of Node, over folders]        node test/measure/pairs.ts --seed 1 --story 17 (that one alone, TRACE=1: its stack)
import '../virtual-clock.ts';
import assert from 'node:assert/strict';
import { ACCOUNT, ACTS, FRESH, HOUR, KINDS, PayDevice, SPEC, SPELLED, api, block, codeOf, edit, expire, noDust, rejected, sentence, spelled, statuses, until, upgraded, wait, type Act, type Fault, type Page } from '../situations.fixture.ts';
import { VaultUnreadOverwriteError } from '../../vault/index.ts';
import { node196 } from '../transfer.fixture.ts';
import { X } from '../situations.x.ts';

const arg = (n: string, d: number) => { const i = process.argv.indexOf(n); return i < 0 ? d : Number(process.argv[i + 1]); }, SEED = arg('--seed', 1), ONE = arg('--story', -1), FIRST = ONE >= 0 ? ONE : arg('--first', 0), COUNT = ONE >= 0 ? 1 : arg('--stories', 400), NODE = process.argv.includes('--node');
if (NODE) { await import('../situations.node.fixture.ts'); await import('../fast-kdf.ts'); }
/** mulberry32: a story is its number and the seed, so one can be told alone. */
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
interface Story { x: X; d: () => number; /** The window or the proof does not answer: the person stops it. */ stuck: boolean; /** The requests that said they are done: whoever presses one of those again asks for a new one. */ done: Set<number>; tried: Set<number>; pages: X['p'][]; /** How the wallet writes the account now. */ account: string; /** A refused request may get into a block after its 30 seconds (LIMITS 24). */ late: boolean; /** It was relayed and said to be refused; another press may take its 30 seconds by itself (a deployment with other arguments). */ lied: boolean }
type Said = (x: X, what: string, e: () => Error) => () => void; const boom: Said = (x, what, e) => () => { x.w.hit(what); throw e(); };
const failing = (x: X, e: () => Error, what: string) => ({ then: (a: any, b: any) => { x.w.hit(what); return Promise.reject(e()).then(a, b); } }) as PromiseLike<unknown>;

/** What holds during a press. Each takes one place of the page's faults (`at`): two that take the same place come one after the other. */
const DURING: Record<string, { at: string; set(s: Story): void }> = {
  'w-refuse': { at: 'submit', set: ({ x }) => { x.f.submit = boom(x, 'refused', rejected); } },
  'w-silent': { at: 'answer', set: ({ x }) => { x.f.answer = x.w.never('no answer to the hand-over'); x.w.later(); } },
  'w-gone': { at: 'relayed', set: ({ x }) => { x.w.later(); x.f.relayed = boom(x, 'lost after it relayed', () => api('Disconnected', 'the connection was lost')); } },
  'w-lied': { at: 'relayed', set: (s) => { const { x } = s; s.lied = true; x.w.later(); x.f.relayed = boom(x, 'relayed, and said refused', rejected); } },
  'w-lied-late': { at: 'relayed', set: (s) => { const { x } = s; s.late = s.lied = true; x.w.later(); x.f.relayed = boom(x, 'relayed, said refused, and in a block after its time', rejected); } },
  'c-node': { at: 'submit', set: ({ x }) => { x.f.submit = boom(x, 'refused by the node', node196); } },
  'c-part': { at: 'submit', set: ({ x }) => { let id = ''; x.f.submit = (tx) => { if (!id) { id = tx; statuses.set(tx, 'FailEntirely'); x.w.hit('in a block, failed'); } }; } },
  'c-index': { at: 'lies', set: ({ x, d }) => { if (d() < 0.5) x.f.relayed ??= () => { edit(x.w.io, (w) => { w.offline = true; }); x.w.hit('the indexer is gone'); }; let n = 0; const since = x.w.io.read().chainTime; x.w.lies = async (_i, real) => { x.w.hit('a wrong answer'); if (n++ % 2) return { nonsense: true }; const a = await real(); return { ...a, found: null, time: new Date(Math.min(+a.time, since)) }; }; /* (one that is behind does not know a later time either) */ } },
  'c-new': { at: 'window', set: ({ x, d }) => { const e = upgraded(); x.f.window = failing(x, () => e[Math.floor(d() * e.length)], 'of a newer ledger'); } },
  'v-dust': { at: 'window', set: ({ x, d }) => { if (d() < 0.5) { x.f.dust = { balance: 0n, cap: 0n }; x.w.hit('no DUST'); } else x.f.window = failing(x, noDust, 'too little DUST'); } },
  'v-silent': { at: 'prove', set: (s) => { s.x.f.prove = s.x.w.never('no proof'); s.stuck = true; } },
  't-late': { at: 'window', set: (s) => { const { x } = s; let answer!: () => void; x.f.window = x.w.counted('no answer yet', new Promise<void>((r) => { answer = r; })); s.stuck = true; setTimeout(() => answer(), 500); } },
  't-over': { at: 'chain', set: ({ x }) => { x.w.later(); x.w.hit('nobody puts it in a block'); } },
  'p-account': { at: 'account', set: ({ x, d }) => { if (d() < 0.5) { x.f.account = 'c1'.repeat(32); x.w.hit('another account'); } else x.f.window ??= { then: (a: any, b: any) => { x.w.hit('another account in the window'); x.f.account = 'c1'.repeat(32); return Promise.resolve().then(a, b); } } as any; } },
  's-fail': { at: 'disk', set: ({ x, d }) => { if (d() < 0.3) { x.w.readFails = 1 + Math.floor(d() * 3); return; } const k = 1 + Math.floor(d() * 14), on = d() < 0.5; let i = 0; x.p.d.life.on = (what) => { if (/hand over|answered|wallet asked|store put|^key$/.test(what)) return; if (++i === k || (on && i > k)) { x.w.hit('a write failed'); throw Object.assign(new Error('the disk is full'), { name: 'QuotaExceededError' }); } }; } },
  // what holds from the start, whatever comes (APP)
  'a-types': { at: 'value', set: () => {} },
  'p-fresh': { at: 'args', set: () => {} },
};
/** The rows that take such a thing of the app, and the row then. */
const APP: Record<string, (a: Act, d: () => number, hit: (w: string) => void) => Act | undefined> = {
  'a-types': (a, d, hit) => { // a value of the app that JSON has not: in the private state from the first one on, in the first state of a deployment
    const [what, v] = KINDS[Math.floor(d() * KINDS.length)]; if (['key', 'pay', 'plain'].includes(a.row)) return undefined; hit(what);
    if (a.row === 'deploy') return { ...a, press: (w, p, n) => a.press(w, { ...p, s: new Proxy(p.s, { get: (s: any, k) => (k === 'deploy' ? (o: any) => s.deploy({ ...o, initialPrivateState: { extra: v } }) : typeof s[k] === 'function' ? s[k].bind(s) : s[k]) }) }, n) };
    return { ...a, prep: async (w, p, fresh) => { if (!fresh) return a.prep(w, p, false); const j = await p.s.joinAsNew(SPEC, { votes: 0, secret: 's', extra: v }); if (!j.ok) throw new Error(j.advice.code); w.extra = v; p.c = j.contract; } };
  },
  'p-fresh': (a, _d, hit) => { const f = FRESH[a.row]; if (f) hit('another argument at every press'); return f; },
  'a-over': (a) => (['call', 'batch', 'steps'].includes(a.row) ? a : undefined),
};
/** The request that is pressed next: the first one, and when that is done another one. 0: both are. */
const next = (s: Story) => (read(s), [1, 2]).find((n) => !s.done.has(n)) ?? 0;
const one = async (s: Story, p: X['p'], n: number) => { if (!n) return undefined; s.tried.add(n); const r = await s.x.press(p, n, { alone: false }); if (r.ok || (r.status === 'already-done' && !r.sendAgain)) s.done.add(n); return r; };
const press = async (s: Story): Promise<void> => {
  const { x } = s; if (!s.stuck) { await one(s, x.p, next(s)); return; }
  const old = new Set(x.p.s.rows); let over = false; const p = one(s, x.p, next(s)).finally(() => { over = true; }); p.catch(() => {}); let row: any; await until('a way to stop, or an answer', () => over || !!(row = x.p.s.rows.findLast((r) => r.cancel && !old.has(r)))); if (!over) { x.say(`(stopped at ${row.advice.code})`); await row.cancel(); } await p; s.stuck = false;
};
/** What the page has shown the person (a new key: nobody presses again). */
const read = (s: Story) => { for (const n of s.tried) if (s.x.a.told?.(s.x.w, s.x.p, n)) s.done.add(n); };
const opened = async (s: Story, o: Parameters<X['again']>[0] = {}) => { read(s); s.x.f.calm(); s.x.p.d.life.on = undefined; s.x.f.account = s.account; edit(s.x.w.io, (w) => { w.offline = false; }); s.x.w.lies = undefined; s.x.w.readFails = 0; await s.x.again(o); read(s); };
/** Another device goes on with the code, or this one after everything on it was deleted. */
const moved = async (s: Story, f?: Fault, wiped = false) => {
  const { x } = s, old = x.p; if (wiped || s.d() < 0.5) { old.s.stop(); old.closed = true; } x.w.lies = undefined; x.w.readFails = 0; edit(x.w.io, (w) => { w.offline = false; }); const dev = new PayDevice(x.w.bank); if (wiped) x.w.d = dev;
  const b = await x.w.page(dev, { timing: x.a.timing, ...(f ? { f } : {}) }); x.w.hit(wiped ? 'nothing is left on this device' : 'another device');
  if (wiped && s.d() < 0.5) { x.p = b; x.say(`(opened: ${b.s.recovered.map((r) => r.advice.code).join() || 'nothing'})`); let there = true; await x.a.prep(x.w, b, false).catch((e: any) => { if (!e.said) throw e; there = false; x.say(`(join: ${e.said})`); }); if (there) await one(s, b, next(s)); }
  const back = await b.s.restoreBackup(null, x.w.code); x.say(`(there: ${back.advice.code})`); if (x.a.holds && x.w.all().length) assert.ok(back.ok, back.advice.text); x.p = b; if (!back.ok) x.w.code = await x.w.p.ready(b.s); await x.a.prep(x.w, b, false); read(s);
};
/** The app writes its state over the one that is there, and has not read it. */
const writeOver = async (x: X, p: Page) => { let e: any; try { await p.s.providers.privateStateProvider.forContract(SPEC.contractAddress).set(x.a.id, { votes: 0, secret: 'fresh' }); } catch (y) { e = y; } return e; };
/** What happens at a moment: `press`: the press it comes into, whose faults hold already. */
const COMES: Record<string, (s: Story) => Promise<void>> = {
  ...Object.fromEntries((['before', 'after', 'landed'] as const).map((at) => [`cut-${at}`, async (s: Story) => { // (a request that what holds stops before the hand-over never gets there: the page dies all the same)
    const { x } = s, { life } = x.p.d; let seen = 0; const die = () => { x.w.hit(`cut ${at}`); life.dead = true; life.on = undefined; throw new Error('killed'); }, was = life.on; let over = false;
    life.on = (what) => { was?.(what); if (what === 'hand over' && ++seen === x.a.nth) { if (at === 'before') die(); if (at === 'after') x.w.later(); } else if (what === 'answered' && seen === x.a.nth) die(); }; const n = next(s) || 2; if (next(s)) { s.tried.add(n); void x.a.press(x.w, x.p, n).catch(() => {}).then((r) => { if (r?.ok) s.done.add(n); over = true; }); } else over = true;
    await until('it was cut', () => { if (!life.dead && s.stuck && x.w.hits) { life.dead = true; x.w.hit(`cut ${at}`); } return life.dead || over; }); await wait(5); if (!life.dead) { life.dead = true; x.w.hit(`closed after its answer`); } s.stuck = false; await opened(s); }])),
  power: async (s) => { const disk = await s.x.w.disk(s.x.p.d); if (s.d() < 0.7) await press(s); s.x.p.d.life.dead = true; s.x.w.hit('the store went back'); await opened(s, { level: disk }); },
  'p-same': async (s) => { const { x } = s; x.w.hit('three times at once'); s.stuck ? await press(s) : await Promise.all(((n) => [1, 2, 3].map(() => one(s, x.p, n)))(next(s))); },
  'p-diff': async (s) => { const { x } = s; x.w.hit('another one beside it'); if (s.stuck) { await press(s); x.calm(); } await Promise.all([1, 2].filter((n) => !s.done.has(n)).map((n) => one(s, x.p, n))); },
  'p-tab': async (s) => { const { x } = s, bad = x.w.readFails; x.w.readFails = 0; const t = await x.w.page(x.p.d, { timing: x.a.timing }); await x.a.prep(x.w, t, false); x.w.readFails = bad; x.w.hit('two tabs'); await Promise.all([press(s), one(s, t, next(s))]); s.pages.push(t); if (s.d() < 0.5) { const p = x.p; x.p = t; s.pages.push(p); } },
  'p-device': async (s) => { if (s.d() < 0.7) await press(s); await moved(s); },
  's-wiped': async (s) => { if (s.d() < 0.7) await press(s); await moved(s, undefined, true); },
  'p-spell': async (s) => { if (s.d() < 0.7) await press(s); s.x.w.hit('the same account, spelled in another way'); s.account = SPELLED; if (s.d() < 0.7) await opened(s, { f: spelled() }); else await moved(s, spelled()); },
  'c-other': async (s) => { // a chain made anew under the same name, or a wallet on another network; and back
    const { x } = s; if (s.d() < 0.7) await press(s); x.calm(); await wait(5); const was = x.w.io.read(), n = x.w.all().length; x.w.hit('another chain');
    if (s.d() < 0.5) { x.w.io.write({ ...was, landed: {}, mempool: {}, genesis: 'ff'.repeat(32) }); await x.again({ attach: false }).then(() => x.say('(it starts there)'), (e) => { if (!e.advice) throw e; x.say(`(start: ${e.advice.code})`); sentence(e.advice); }); if (!x.p.closed) x.p.s.stop(); }
    else { x.w.io.write({ ...was, genesis: 'ff'.repeat(32) }); await x.again({ attach: false, env: { networkId: 'preview' } }); try { await x.a.prep(x.w, x.p, false); const r = await x.a.press(x.w, x.p, next(s) || 1); assert.ok(!r.ok, 'a request went to another chain with the data of this one'); sentence(r.advice); } catch (e: any) { if (!e.said) throw e; x.say(`(join: ${e.said})`); } assert.equal(x.w.all().length, n, 'nothing went to the other chain'); }
    x.w.io.write(was); await opened(s); },
  'a-over': async (s) => { const { x } = s; if (s.d() < 0.7) await press(s); await opened(s); const e = await writeOver(x, x.p); assert.ok(e instanceof VaultUnreadOverwriteError, `the app wrote over it: ${e}`); x.w.hit('the app writes over a state it has not read'); let y: unknown = e; x.f.relayed = () => { void writeOver(x, x.p).then((z) => { y = z; }); }; await press(s); await wait(5); assert.ok(y instanceof VaultUnreadOverwriteError || (y as any)?.name === 'PendingCallError' || y === undefined, `beside a request: ${y}`); },
  't-frozen': async (s) => { // the page stands still between the hand-over and the answer, longer than the request can live; another tab goes on
    const { x } = s; if (s.stuck) { await press(s); x.calm(); x.f.account = s.account; } const bad = x.w.readFails; x.w.readFails = 0; const t = await x.w.page(x.p.d, { timing: x.a.timing }); await x.a.prep(x.w, t, false); x.w.readFails = bad; const n = next(s), was = x.w.all().length; let wake!: () => void, over = false;
    x.f.answer = x.w.counted('stands still', new Promise<void>((r) => { wake = r; })); x.w.later(); const slow = one(s, x.p, n).finally(() => { over = true; }); slow.catch(() => {}); await until('it was handed over, or is over', () => over || x.w.all().length > was); await wait(5); x.w.hit('another tab goes on'); if (!s.done.has(n)) await one(s, t, n); block(x.w.io); edit(x.w.io, (w) => { w.chainTime += 3 * HOUR; }); (t.heard ??= []).push(...await t.s.recover()); await wait(5); wake(); await slow; s.pages.push(x.p); x.p = t; read(s); },
  't-both': async (s) => { const { x } = s; x.w.hit('beside a recovery and a backup'); const [, , f] = await Promise.all([press(s), x.p.s.recover().catch((e: any) => { x.say(`(recover threw: ${e.advice?.code ?? 'no sentence'})`); if (!e.advice) throw new Error(`recover() threw without a sentence: ${e.message}`); sentence(e.advice); }), x.p.s.makeBackup()]); sentence(f.advice); },
};
const LATE = 31_000, NAMES = [...Object.keys(DURING), ...Object.keys(COMES)], pairs = new Map<string, number>(), rows = new Map<string, number>(); let hits = 0, now = '', failed = 0, told = 0, limits = 0;

async function story(i: number): Promise<void> {
  const d = dice((SEED * 1_000_003 + i * 7919) | 0), pick = <T>(l: T[]) => l[Math.floor(d() * l.length)], row = pick(ACTS), seen: string[] = [], fits = (n: string) => !APP[n] || !!APP[n](row, () => 0, () => {}); let first = pick(NAMES); while (!fits(first)) first = pick(NAMES); let two = pick(NAMES); while (two === first || !fits(two)) two = pick(NAMES);
  const a = [...new Set(['p-fresh', first, two])].reduce((y, n) => ((n === first || n === two) && APP[n] ? APP[n](y, d, (w) => { seen.push(w); })! : y), row);
  const cell = { say() {}, also() {}, hits: 0, limit() {} } as any, whole = { yes: false }, x = new X({ ...a, kept: async (w, p) => { if (whole.yes) await a.kept(w, p); } }, cell), s: Story = { x, d, stuck: false, done: new Set(), tried: new Set(), pages: [], account: ACCOUNT, late: false, lied: false }; for (const w of seen) x.w.hit(w); x.w.settleMs = 30_000; x.w.waitMs = 400; x.w.stallMs = 20;
  const [had, then] = DURING[first] || !DURING[two] ? [first, two] : [two, first], same = COMES[had] ? false : COMES[then] ? d() < 0.7 : DURING[had].at !== DURING[then].at && d() < 0.6, name = `${a.row}: ${had} ${same ? 'with' : 'then'} ${then}`; now = name;
  try {
    await x.start(); x.w.stallMs = 20; if (COMES[had]) await COMES[had](s); else DURING[had].set(s); if (!same) { if (!COMES[had]) await press(s); if (s.late) await wait(LATE); x.calm(); x.f.account = s.account; x.w.later(false); }
    if (COMES[then]) await COMES[then](s); else { DURING[then].set(s); await press(s); }
    x.calm(); for (const p of s.pages) x.calm(p); x.f.account = s.account; if (s.late && Object.keys(x.w.io.read().mempool).length) { await wait(LATE); read(s); for (const n of s.tried) if (!s.done.has(n)) await one(s, x.p, n); } if (d() < 0.25 && (had === 't-over' || then === 't-over') && !Object.keys(x.w.io.read().landed).length) { expire(x.w.io, 2 * HOUR); await x.p.s.recover(); } else block(x.w.io); await wait(5);
    if (d() < 0.3 && !x.p.closed) await opened(s);
    if (!s.tried.size) await one(s, x.p, 1); read(s);
    for (const n of s.tried) if (!s.done.has(n)) await x.follow(x.p, n).catch(async (e) => { // what a block refused is over when its time is (situation c-part)
      if (!/^eight presses/.test(e.message)) throw e; expire(x.w.io, 2 * HOUR); await x.p.s.recover(); x.say('(its time is over)'); await x.follow(x.p, n); });
    (x.p.heard ??= []).push(...await x.p.s.recover()); await wait(5); whole.yes = true; await x.end(x.p, ...s.tried);
    if (a.row !== 'key') for (const y of x.w.p.went) assert.ok(await y.held, `transaction ${y.tx.slice(0, 8)} (${x.w.made.get(y.tx)}) went to the wallet before its envelope was there`); /* (of a new key the envelope has a note of its own: kept() shows it where a device was restored) */ if (!x.w.hits) told++; hits += x.w.hits; const k = [had, then].sort().join('+'); if (x.w.hits) pairs.set(k, (pairs.get(k) ?? 0) + 1); rows.set(a.row, (rows.get(a.row) ?? 0) + 1); if (ONE >= 0) console.log(`ok ${name}: ${x.told.join(' > ')}`);
  } catch (e: any) {
    if (s.lied && /in effect [\d,]*[2-9]/.test(e.message)) { block(x.w.io); const heard = [...x.p.heard ?? [], ...await x.p.s.recover().catch(() => [])]; await wait(10); if ([...heard, ...x.p.s.recovered, ...x.p.s.rows].some((r) => r.advice.code === 'double-landing' || r.advice.code === 'refused-landed' || r.reason === 'refused-landed')) { limits++; hits += x.w.hits; return; } }
    if (x.told.some((t) => t.includes('double-landing'))) { limits++; hits += x.w.hits; return; } // LIMITS 24: a request that was said to be refused may be in a block later than 30 seconds; the person was told so
    failed++; console.log(`RED story ${i} seed ${SEED} ${name}: ${String(e.message ?? e).split('\n')[0].slice(0, 260)} | ${x.told.join(' > ')}`); if (process.env.TRACE) console.log(e.stack, e.cause?.stack ?? ''); } finally { x.w.stop(); }
}
/** An hour of the virtual clock: a story that waits for something that never comes. */
for (let i = FIRST; i < FIRST + COUNT; i++) { let t: any; await Promise.race([story(i), new Promise<void>((r) => { t = setTimeout(() => { failed++; console.log(`RED story ${i} seed ${SEED} never ended: ${now}`); r(); }, 3_600_000); })]); clearTimeout(t); }
console.log(`pairs${NODE ? ' (Node)' : ''}: ${COUNT} stories from ${FIRST}, seed ${SEED}, ${pairs.size} pairs of ${NAMES.length} situations, ${hits} hits, ${told} without one, ${limits} as LIMITS 24 says, ${failed} red; ${[...rows].sort().map(([r, n]) => `${r} ${n}`).join(', ')}`);
console.log(`PAIRS ${[...pairs].map(([k, n]) => `${k}=${n}`).sort().join(' ')}`); process.exit(failed ? 1 : 0);
