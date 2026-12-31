// Two tabs of one device whose backup buttons are pressed together (INVARIANTS I880): takeOver(), restoreBackup(), setUpBackup(), confirmCode(), forgetBackup() and continueWithout(), each pair of
// them, the first one held at each of its awaits in turn while the second one goes through. Afterwards the device is where the last answer said, and one press of what a sentence names leads on.
// node test/tabs-backup.unit.ts [part of a name]: only those. Each pair is held at each question to the store, and at every 40th of all the awaits (where the device has a code and a store; CLOSE: more often), from another start in each pair (STEP=n: every nth; ALL=1: every single one, for hours).
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { openBox } from '../portable/index.ts';
import { memoryWorld } from './deploy.fixture.ts';
import { Device, Person, SPEC, SPEC2, after, fresh, join, said, state, until, wait, type Page } from './backup-first.fixture.ts';

/** Counts what a tab asks of its store, its database and its locks, and holds the one with the number `at` until go(). */
class Gate {
  n = 0; at = Infinity; what = ''; private on = () => {}; private open = () => {}; held = new Promise<void>((r) => { this.on = r; }); go = () => this.open(); private wall = new Promise<void>((r) => { this.open = r; });
  private was = '';
  /** Reads of the database one after the other are one place, but with ALL=1. */
  async pass(what: string) { const row = !process.env.ALL && /^db.get/.test(what) && /^db.get/.test(this.was); this.was = what; if (row || (this.store && !what.startsWith('store'))) return; if (this.n++ === this.at) { this.what = what; this.on(); await this.wall; } }
  store = false; /** store: only what the store is asked is counted. */ start(at: number, store: boolean) { this.n = 0; this.at = at; this.store = store; }
  of<T extends object>(o: T, name: string, only?: string[]): T {
    return new Proxy(o, { get: (t: any, k) => { const f = t[k]; if (typeof f !== 'function') return f; if (typeof k !== 'string' || (only && !only.includes(k))) return f.bind(t); return async (...a: unknown[]) => { await this.pass(`${name}.${k}`); return f.apply(t, a); }; } }) as T;
  }
}
interface Set { p: Person; d: Device; a: string; b: string; fileB: string; gate: Gate; one: Page; two: Page; /** The code of the device as the envelope was to be deleted. */ forgets?: string }
type Op = (s: Set, t: Page) => Promise<any>;
const code = async (t: Page) => ((await t.vault.record('backup')) ?? {}) as { code?: string; place?: string; other?: string; without?: string; confirmed?: true };
const OPS: Record<string, Op> = {
  takeOver: (_, t) => t.takeOver(),
  'restore another code': (s, t) => t.restoreBackup(null, s.b),
  'restore its code': (s, t) => t.restoreBackup(null, s.a),
  'restore a file': (s, t) => t.restoreBackup(s.fileB, s.b),
  setUp: (_, t) => t.setUpBackup(),
  'setUp by hand': (_, t) => t.setUpBackup({ with: 'file' }),
  confirm: (s, t) => { const q = t.codeQuestion(); return t.confirmCode(s.a.split('-')[q.group - 1]); },
  forget: async (s, t) => { s.forgets = (await code(s.two)).code; const advice = await t.forgetBackup(); return { ok: advice.code === 'backup-forgotten', advice }; },
  without: async (_, t) => { const advice = await t.continueWithout(); return { ok: advice.code === 'backup-without', advice }; },
};
/** Not a button: another device takes the backup over and goes on, and this tab is told so at its next request. */
const AWAY = 'another device goes on';
OPS[AWAY] = async (s, t) => { const o = await s.p.open(new Device(s.p.io)), got = await o.restoreBackup(null, s.a); if (got.ok) await (await join(o)).vote('o'); await wait(50); o.stop(); const v: any = await (await join(t)).vote('y'); return { ok: got.ok && v.advice?.code === 'changed-elsewhere', advice: { code: v.advice?.code ?? 'ok', text: 'what the tab was told' } }; };
/** Where a tab may be between two writes that belong together, more closely. */
const CLOSE: Record<string, number> = { 'ready: setUp by hand | restore another code': 4, 'ready: confirm | restore another code': 1, 'ready: forget | restore another code': 1, 'ready: restore its code | restore another code': 5, [`ready: without | ${AWAY}`]: 2, [`ready: setUp by hand | ${AWAY}`]: 5 };
/** ready: the device has a code of its own, and its backups go into the store. other: another device went on with it. asked: its code was shown, and not asked back yet. */
type From = 'ready' | 'other' | 'asked';
async function setting(from: From): Promise<Set> {
  const io = memoryWorld(), p = new Person(io), e = await p.open(new Device(io)), b = await p.ready(e); assert.equal(said(await (await fresh(e, SPEC2)).vote('b')), 'ok');
  const f = await e.makeBackup(); assert.ok(f.ok); const fileB = f.ok ? await f.file.text() : ''; await wait(50); e.stop();
  const d = new Device(io), gate = new Gate(), one = await p.open(d, { more: { levelFactory: () => gated(gate, d), locks: gate.of(d.locks, 'locks', ['request']) } as any, opts: { backupStore: gate.of(p.shelf.for(d.life), 'store') } });
  let a: string; if (from === 'asked') { const x = await one.setUpBackup(); assert.ok(x.ok); a = x.ok ? x.code : ''; p.codes.add(a); } else { a = await p.ready(one); assert.equal(said(await (await fresh(one)).vote('a')), 'ok'); }
  await wait(50); const two = await p.open(d);
  if (from === 'other') { const o = await p.open(new Device(io)); assert.ok((await o.restoreBackup(null, a)).ok); assert.equal(said(await (await join(o)).vote('o')), 'ok'); await wait(50); o.stop(); await one.takeOver.length; assert.match(said(await (await join(one)).vote('x')), /changed-elsewhere/); assert.match(said(await (await join(two)).vote('x')), /changed-elsewhere/); }
  return { p, d, a, b, fileB, gate, one, two };
}
/** The database as this tab has it: its sublevels are the shared ones, and each read or write of this tab passes the gate. */
function gated(gate: Gate, d: Device): any {
  const wrap = (db: any): any => new Proxy(db, { get: (t, k) => { const f = t[k]; if (typeof f !== 'function') return f; if (k === 'sublevel') return (...a: unknown[]) => wrap(f.apply(t, a)); if (['get', 'put', 'del', 'batch', 'getMany'].includes(k as string)) return (...a: unknown[]) => (k === 'batch' && !a.length ? f.apply(t, a) : gate.pass(`db.${String(k)}`).then(() => f.apply(t, a))); return f.bind(t); } });
  return wrap(d.level);
}
/** What is wrong after both, or undefined. */
async function wrong(s: Set, x: string, y: string, last: string, r: Record<string, any>, /** The second one was through while the first one was held, which had looked by then of which code the device is. */ during: boolean, /** It was held at a question to the store. */ store: boolean): Promise<string | undefined> {
  const { p, d } = s, k = await code(s.two), names = { 'restore another code': s.b, 'restore its code': s.a } as Record<string, string>;
  for (const [name, q] of Object.entries(r)) { if (q.advice.text.length < 10) return `${name} says nothing`; if (q.ok && q.file && q.code) { const o = await openBox(await q.file.text(), q.code).then(() => true, () => false); if (!o) return `${name}: the file does not open with the code beside it`; } }
  // the code: that of the one that was through while the other one was held; and who asked the store before it was through hears that (after its last look a tab knows nothing of what the other one does)
  if (during && r[y]?.ok && names[y] === s.b && k.code !== s.b) return `${y} was through (${r[y].advice.code}), and the device is with another code`;
  const saidIt = [last, last === x ? y : x].find((n) => r[n]?.ok && names[n]); if (store && saidIt && k.code !== names[saidIt]) return `${saidIt} said ok (${r[saidIt].advice.code}), and the device is with another code`;
  if ([x, y].includes('restore another code') && r['restore another code'].ok && [x, y].some((n) => n === 'takeOver' && r[n].ok) && k.code !== s.b) return 'the code that somebody typed is not the one of the device';
  if (r.confirm?.ok && last === 'confirm' && k.code !== s.a) return 'confirmed a code that is not the one of the device any more';
  if (r[AWAY]?.ok && y === AWAY && (x === 'without' || x === 'setUp by hand') && r[x].ok && !k.other) return `${x} went past another device that nobody was told of`;
  // the envelope of the other code is not deleted by who asked for this device's own to go
  let there = false; for (const { text } of p.shelf.data.values()) if (await openBox(text, s.b).then(() => true, () => false)) there = true; if (!there && !(r.forget?.ok && s.forgets === s.b)) return 'the envelope of the other code is gone';
  s.one.stop(); s.two.stop(); await wait(20); const t = await p.open(d), has = await state(t), none = !has && !await state(t, SPEC2), spec = has || none ? SPEC : SPEC2; let first: any = null;
  if (none) { first = await fresh(t).catch(() => null); if (!first) return 'nothing is here, and nothing begins'; }
  const c = first ?? await join(t, spec); let v: any; const heard: string[] = [];
  for (let i = 0; i < 6; i++) {
    v = await after(() => c.vote('z')); heard.push(said(v)); if (v.ok) break;
    if (/take over|takeOver|Bring everything|Continue on this device/i.test(v.advice.text) || v.advice.code === 'changed-elsewhere') { const o = await t.takeOver(); heard.push(`takeOver ${o.advice.code}`); if (o.ok) continue; }
    const b = await t.setUpBackup({ showCode: async () => {}, ask: async () => null }); heard.push(`setUp ${b.advice.code}`); if (b.ok && !b.confirmed) { const q = t.codeQuestion(); await t.confirmCode(b.code.split('-')[q.group - 1]); }
  }
  if (!v.ok) return `a dead end: ${heard.join(', ')}`;
  const now = await code(t); t.stop(); if (now.without) return undefined; // (it says so on the screen)
  const box = [...p.shelf.data.values()].map((z) => z.text); if (now.place === 'store') { let in_ = false; for (const z of box) { const o = await openBox(z, now.code!).catch(() => null); if (o) in_ = o.payload.contracts.some((q) => q.contractAddress === spec.contractAddress); } if (!in_) return 'the last request is not in the envelope of this device\'s code'; }
  return undefined;
}

const alive = setInterval(() => {}, 60_000); (alive as any).ref?.(); const only = process.argv.slice(2).join(' '); let bad = 0, told = 0, start = 0; const said_ = new Map<string, number>();
for (const from of ['ready', 'other', 'asked'] as From[]) for (const x of Object.keys(OPS)) for (const y of Object.keys(OPS)) {
  const name = `${from}: ${x} | ${y}`; if (x === AWAY || (y === AWAY && !CLOSE[name])) continue; if (only && !name.includes(only)) continue;
  const every = process.env.ALL ? 1 : Number(process.env.STEP ?? CLOSE[name] ?? 40); let n = 0;
  for (const store of process.env.STEP || process.env.ALL ? [false] : from === 'ready' ? [true, false] : [true]) for (let step = store ? 1 : every, at = store || process.env.ALL ? 0 : start++ % step; ; at += step) {
    if ((x === 'forget' || x === 'confirm') && !store && at < 2) continue; // (it has not looked yet of which code it is: the same as pressed after the other one)
    const s = await setting(from); s.gate.start(at, store); let over = false, last = ''; const r: Record<string, any> = {}, same = x === y ? `${y} ` : y;
    const p1 = OPS[x](s, s.one).then((q) => { over = true; r[x] = q; last = x; }); await Promise.race([p1, s.gate.held]); if (over) { s.gate.at = Infinity; s.gate.go(); await wait(100); s.one.stop(); s.two.stop(); break; }
    let done = false; const p2 = OPS[y](s, s.two).then((q) => { r[same] = q; done = true; last = same; }); await Promise.race([p2, wait(2_000)]); if (done) await wait(500); const what = s.gate.what; s.gate.go(); await Promise.all([p1, p2]); n++; told++;
    if (process.env.EACH) console.log(`${at} ${what} ${done ? '' : 'both'} ${x}: ${r[x].advice.code} ${y}: ${r[same].advice.code} last ${last} code ${(await code(s.two)).code === s.a ? 'a' : 'b'}`);
    const w = await wrong(s, x, same, last, r, done && (store || at >= 3), store).catch((e) => `threw ${String((e as Error)?.stack ?? e).slice(0, 300)}`);
    if (w) { bad++; const key = `${name}: ${w}`; said_.set(key, (said_.get(key) ?? 0) + 1); if (said_.get(key) === 1) console.log(`RED ${name}, held at ${at} (${what}${done ? '' : ', both at once'}): ${w}   [${x}: ${r[x].advice.code}; ${y}: ${r[same].advice.code}; last ${last}]`); }
  }
  if (process.env.SHOW) console.log(`${name}: ${n}`);
}
console.log(`${told} stories, ${bad} red`); void until; process.exit(bad ? 1 : 0);
