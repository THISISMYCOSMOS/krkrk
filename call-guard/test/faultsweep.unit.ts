// I332-I338: ONE read or write that failed, or that did less than it was asked, never becomes a verdict. Every thing a person can press on the start path, with the n-th read of
// each place that is read, and the n-th write of each place that is written, failing: once, one row or file for a moment (a little longer than it is asked again), and from then on; for every n until the press does not get that far. A write fails
// before it is done, or after it (it is there, and an error is what comes back: a folder that could not be synced, a connection that was lost); in Node a write also writes only a part of what it was given.
// Then the disk is well again, and it is asked: is the state there, is the request in effect once, is the signing key the one it was, was anything healthy called
// damaged, gone or another one, did every sentence say what was so, and does the person get on by doing what it says.
//   node test/faultsweep.unit.ts [browser|node] [what is in the name of the case]        a part of it, drawn by SEED
//   ALL=1 node test/faultsweep.unit.ts browser call                                      every n
//   ... RESUME=/tmp/x BUDGET=280 SKIP='store read'                                   that in parts of so many seconds, going on where the last one ended; without these rows
//   CASE='press call | level read once | 7' node test/faultsweep.unit.ts browser         this one, and what was said
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { MemoryLevel } from 'memory-level';
import { MemoryJournalStore } from '../src/browser.ts';
import { rawVault } from './start.fixture.ts';
import { Paper } from './backup-first.fixture.ts';
import { ACTS, KEY, OTHER, PLAIN, PayDevice, SPEC, block, codeOf, edit, expire, sentence, textCode, until, wait, type Act, type Page } from './situations.fixture.ts';
import { X } from './situations.x.ts';
import { adopting, oldAppOf } from './situations.old.ts';
import { bare, fakeFind } from './start.fixture.ts';

const [side = 'browser', ...words] = process.argv.slice(2), asked = words.join(' '), CASE = process.env.CASE ?? (/ \| \d+$/.test(asked) ? asked : undefined), ONLY = CASE ? '' : asked, NODE = side === 'node', ALL = !!process.env.ALL, SEED = Number(process.env.SEED ?? 1), FEW = Number(process.env.FEW ?? (!ONLY ? 1 : process.env.MUTANT ? 1e6 : 2));
if (NODE) await import('./situations.node.fixture.ts');

// ---------------------------------------------------------------- the one read or write that fails
/** while: this one thing (a row, a file) for a little longer than it is asked again (src/core/again.ts): the one who asked has had no answer, and everybody else has. */
type How = 'once' | 'while' | 'on' | 'after' | 'short'; interface Arm { place: string; kind: 'read' | 'write'; how: How; n: number }
const WHILE_MS = 130; let since = 0, which = '', arm: Arm | undefined, i = 0, hits = 0, /** How often each place is asked, while they are counted. */ tally: Map<string, number> | undefined;
const EIO = (kind: string) => (NODE ? Object.assign(new Error(`EIO: i/o error, ${kind}`), { code: 'EIO', errno: -5, syscall: kind }) : new DOMException(`Internal error: the ${kind} failed`, 'UnknownError'));
/** One of these happens now: does it fail? */
const now = (place: string, kind: 'read' | 'write', what = ''): How | undefined => {
  if (!arm) return; tally?.set(`${place} ${kind}`, (tally.get(`${place} ${kind}`) ?? 0) + 1); if (arm.place !== place || arm.kind !== kind) return; const k = i++; if (k !== arm.n && !(k > arm.n && (arm.how === 'on' || (arm.how === 'while' && what === which && performance.now() - since < WHILE_MS)))) return; if (k === arm.n) { since = performance.now(); which = what; } hits++; return arm.how;
};
const read = async <T>(place: string, fn: () => Promise<T>, what: string): Promise<T> => { if (now(place, 'read', what)) throw EIO('read'); return fn(); };
const write = async <T>(place: string, fn: () => Promise<T>): Promise<T> => { const how = now(place, 'write'); if (how && how !== 'after') throw EIO('write'); const r = await fn(); if (how) throw EIO('write'); return r; };
const patch = (o: any, place: string, reads: string[], writes: string[]) => { for (const [names, by] of [[reads, read], [writes, write]] as const) for (const k of names) { const f = o[k]; if (typeof f === 'function') o[k] = function (this: any, ...a: unknown[]) { return by(place, () => f.apply(this, a), String(a[0])); }; } return o; };
patch(MemoryLevel.prototype, 'store', ['_get', '_getMany'], ['_put', '_del', '_batch']);
if (!NODE) { patch(MemoryJournalStore.prototype, 'journal', ['get'], ['create', 'put', 'remove']); patch(MemoryJournalStore.prototype, 'list', ['list'], []); }
else {
  const placeOf = (f: unknown): string | undefined => { const at = typeof f === 'number' ? fds.get(f) : String(f); return at === undefined || !at.includes('cg-situations-') ? undefined : /\/(journal|deploys|payments)\//.test(`${at}/`) ? (at.endsWith('/salt') ? 'salt' : 'journal') : /\/(copies|locks)\b/.exec(at)?.[1] ?? (/backups?\b/.test(at) ? 'backups' : 'other'); };
  const fds = new Map<number, string>(), real: any = { ...fs }, F = fs as any;
  const sync = (name: string, kind: 'read' | 'write' | ((a: any[]) => 'read' | 'write'), which = 0) => { F[name] = (...a: any[]) => {
    const place = arm && placeOf(a[which]), k = typeof kind === 'function' ? kind(a) : kind, how = place ? now(place, k, String(a[which])) : undefined; if (how && how !== 'after' && how !== 'short') throw EIO(name);
    const r = real[name](...a); if (name === 'openSync') fds.set(r, String(a[0])); if (how === 'after') throw EIO(name); return r;
  }; };
  for (const x of ['readFileSync', 'readdirSync', 'statSync']) sync(x, 'read'); for (const x of ['renameSync', 'linkSync']) sync(x, 'write', 1); for (const x of ['unlinkSync', 'fsyncSync']) sync(x, 'write'); sync('openSync', (a) => (a[1] === 'r' || a[1] === undefined ? 'read' : 'write'));
  F.closeSync = (fd: number) => { real.closeSync(fd); fds.delete(fd); };
  // the n-th write of a file takes a part of it, or (once, on) none
  F.writeSync = (fd: number, b: any, off = 0, ...rest: any[]) => { const place = arm && placeOf(fd), how = place ? now(place, 'write') : undefined; if (how === 'once' || how === 'on') throw EIO('write'); if (how === 'short' && !rest.length) { const x = typeof b === 'string' ? Buffer.from(b) : b; return real.writeSync(fd, x, off, Math.max(1, (x.length - off) >> 1)); } return real.writeSync(fd, b, off, ...rest); };
  syncBuiltinESMExports();
}
/** The world of the table, with every place of it in the hand of the sweep. */
class S extends X {
  constructor(a: Act) {
    super(a, { say: (s: string) => { if (CASE) console.log('   said', s); }, also: () => {}, limit: () => {}, hits: 0 } as any); const { w } = this, copies = w.copies.bind(w);
    if (!NODE) w.copies = (d: PayDevice) => patch(copies(d), 'copies', ['get', 'kept'], ['put']);
    // a page that did not start leaves its device as it is then, and the next one is opened on that
    const half = new Map<Page, PayDevice>(); w.again = async (p, o = {}) => {
      p.s.stop(); p.closed = true; const was = half.get(p) ?? p.d, failing = arm; arm = undefined; const d = await was.died(); w.disks.set(d, w.disks.get(was) ?? new Map()); const kept = w.p.keys.get(was); if (kept) w.p.keys.set(d, kept); if (w.d === was) w.d = d; half.set(p, d);
      if (o.level) { if (d.level.status !== 'open') await d.level.open(); await d.level.clear(); await d.level.batch(o.level as any); d.life.steps = []; } arm = failing; const q = await w.page(d, o); half.delete(p); return q;
    };
    const shelf = w.p.shelf.for.bind(w.p.shelf); w.p.shelf.for = (l) => patch(shelf(l), 'backups', ['get'], ['put', 'delete']);
  }
  /** What was said since then: the rows of onChange, and the notices about the backup. */
  heard(p = this.p, from = 0): string[] { return [...p.s.rows.slice(from).map((r) => { sentence(r.advice); return r.advice.code; }), ...p.s.texts.filter(Boolean).map((t) => textCode(bare(t)) ?? t)]; }
  key = async (p = this.p, at: string = SPEC.contractAddress) => ((await rawVault(p.s.vault).getSigningKey(at as any)) as any)?.value ?? null;
  secret = async (p = this.p) => ((await rawVault(p.s.vault).forContract(SPEC.contractAddress).get(SPEC.privateStateId!)) as any);
}

// ---------------------------------------------------------------- what is pressed
/** said: every answer while the disk failed. */
interface Op { name: string; row?: string; prep(x: S): Promise<any>; run(x: S, c: any): Promise<any>; /** The disk is well again: everything that must be so. r: what run() gave. */ after(x: S, r: any, c: any): Promise<void>; /** Codes that are true here although nothing failed. */ true?: string[] }
const act = (row: string) => ACTS.find((a) => a.row === row)!;
/** The same page and then a new one: the request is in effect once, what it left is on the device, and the next one goes. */
async function getsOn(x: S, r: any, had?: { key: string | null }): Promise<void> {
  x.calm(); block(x.w.io); if (r?.threw) assert.fail(`the press threw: ${r.threw}`); if (!r.opened) x.check(r); if (!r.ok) await x.follow(); await x.end(); await x.again(); await x.end();
  if (had) assert.equal(await x.key(), had.key, 'the signing key is another one');
  await x.follow(x.p, 2); await x.end(x.p, 1, 2);
}
/** (Not X.press(): it looks into the vault for itself, which is to be done when the disk is well.) */
const pressed = async (x: S) => { const r = await x.a.press(x.w, x.p, 1); if (r.advice) sentence(r.advice); return r; };
const keyed = (row: string) => row !== 'deploy' && row !== 'pay' && row !== 'key' && row !== 'plain';
const OPS: Op[] = [
  ...ACTS.flatMap((a): Op[] => [
    { name: `press ${a.row}`, row: a.row, prep: async (x) => { await x.start(); return keyed(a.row) ? { key: await x.key() } : undefined; }, run: pressed, after: getsOn },
    { name: `press-open ${a.row}`, row: a.row, prep: async (x) => { await x.start(); x.w.later(); await x.press(); await wait(20); return keyed(a.row) ? { key: await x.key() } : undefined; }, run: pressed, after: getsOn },
    // the page is closed before anybody was told, and the block comes meanwhile
    { name: `open ${a.row}`, row: a.row, true: ['steps-left'], prep: async (x) => { await x.start(); const key = keyed(a.row) ? await x.key() : undefined; await x.cut('landed'); block(x.w.io); return key === undefined ? undefined : { key }; }, run: (x) => x.again().then(() => ({ ok: true, opened: true })),
      after: async (x, r, c) => { x.calm(); if (r.threw) { const was = x.p; await x.again(); (x.p.heard ??= []).push(...was.s.recovered, ...was.s.rows as any); } /* (what the page before this one said was read) */ await getsOn(x, { ok: false, opened: true, advice: { code: 'checking', text: 'the page was opened again' } }, c); } },
  ]),
  // I80: the store went back to what it was before the last writes, and the second place has them
  ...['call', 'key'].map((row): Op => ({ name: `open after a power cut ${row}`, row, prep: async (x) => { await x.start(); const disk = await x.w.disk(x.p.d); assert.ok((await x.press()).ok); await wait(20); return { disk, key: await x.key(), all: x.a.count(x.w, 1) }; }, run: (x, c) => x.again({ level: c.disk }).then(() => ({ ok: true, opened: true })),
    after: async (x, r, c) => {
      x.calm(); if (r.threw) await x.again(); assert.equal(await x.key(), c.key, 'the signing key is another one than before the power cut'); if (row === 'call') assert.equal((await x.secret()).votes, 1, 'the last state before the power cut'); await x.again(); assert.equal(await x.key(), c.key, 'the key, one page later');
      await x.a.ready?.(x.w, x.p); await x.follow(x.p, 2); await x.end(x.p, 1, 2);
    } })),
  { name: 'joinAsNew', prep: async () => {}, run: async (x) => { x.p = await x.w.page(undefined, {}); const j = await x.p.s.joinAsNew(SPEC, { votes: 0, secret: 's' }); if (!j.ok) sentence(j.advice); return j; }, after: async (x, r) => {
    x.p ??= await x.w.page(undefined, {}); x.calm(); if (!r.ok) { const j = await x.p.s.joinAsNew(SPEC, { votes: 0, secret: 's' }); if (!j.ok) assert.equal(j.advice.code, 'state-exists', `once more: ${j.advice.code}`); }
    const key = await x.key(); x.p = await x.w.again(x.p); const j = await x.p.s.join(SPEC); assert.ok(j.ok, `join after it: ${(j as any).advice?.code}`); if (j.ok) x.p.c = j.contract; if (key) assert.equal(await x.key(), key, 'the signing key is another one');
    x.w.code = await x.w.p.ready(x.p.s); assert.equal((await x.press()).ok, true); await x.end();
  } },
  { name: 'adopt', prep: async (x) => { x.p = await x.w.page(undefined, {}); x.w.code = await x.w.p.ready(x.p.s); return { state: { votes: 0, secret: 's' }, signingKey: KEY, journal: null }; }, run: async (x, old) => { const j = await x.p.s.join(SPEC, { adopt: async () => old }); if (!j.ok) sentence(j.advice); return j; }, after: async (x, _r, old) => {
    x.calm(); const j = await x.p.s.join(SPEC, { adopt: async () => old }); assert.ok(j.ok, `once more: ${(j as any).advice?.code}`); x.p = await x.w.again(x.p); const k = await x.p.s.join(SPEC, { adopt: async () => old }); assert.ok(k.ok, `next page: ${(k as any).advice?.code}`); if (k.ok) x.p.c = k.contract;
    assert.equal(await x.key(), KEY.value, 'the signing key is another one than the old one'); assert.equal((await x.press()).ok, true); await x.end();
  } },
  { name: 'exportBackup', prep: async (x) => { await x.start(); await x.press(); }, run: (x) => x.p.s.makeBackup(), after: async (x, r) => {
    x.calm(); if (!r.ok) r = await x.p.s.makeBackup(); assert.ok(r.ok, `once more: ${r.advice.code}`); const key = await x.key(), d = new PayDevice(x.w.bank), q = await x.w.page(d, {}), b = await q.s.restoreBackup(await r.file.text(), r.code); assert.ok(b.ok, `the file on another device: ${b.advice.code}`);
    assert.equal((await x.secret(q))?.votes, 1, 'the state in the file'); assert.equal(await x.key(q), key, 'the key in the file');
  } },
  { name: 'restoreBackup', prep: async (x) => { await x.start(); await x.press(); const f = await x.p.s.makeBackup(); assert.ok(f.ok); const key = await x.key(), d = new PayDevice(x.w.bank), q = await x.w.page(d, {}); return { text: await (f as any).file.text(), code: (f as any).code, key, q }; }, run: (_x, c) => c.q.s.restoreBackup(c.text, c.code), after: restored },
  { name: 'restore from the store', prep: async (x) => { await x.start(); await x.press(); await wait(500); const key = await x.key(); x.p.s.stop(); return { text: null, code: x.w.code, key, q: await x.w.page(new PayDevice(x.w.bank), {}) }; }, run: (_x, c) => c.q.s.restoreBackup(null, c.code), after: restored },
  // I66: cut off before the signing key was in place; the page is opened again and joins while the disk fails
  { name: 'join after a restore that was cut off', prep: async (x) => {
    await x.start(); await x.press(); const f = await x.p.s.makeBackup(); assert.ok(f.ok); const key = await x.key(), d = new PayDevice(x.w.bank); let q = await x.w.page(d, {}), had = false; const text = await (f as any).file.text(), code = (f as any).code;
    d.life.on = () => { if (had) d.life.dead = true; }; const vault: any = rawVault(q.s.vault); void vault; const steps = d.life.steps.length; d.life.at = steps + CUT; void q.s.restoreBackup(text, code).catch(() => {}); await until('it was cut', () => d.life.dead); had = true; await wait(5);
    return { text, code, key, q };
  }, run: async (x, c) => { c.closed = true; c.q = await x.w.again(c.q, { env: { find: fakeFind(undefined, { tag: 'schnorr', value: '99'.repeat(32) }) } }); /* (as midnight-js does: where no signing key is, it makes one and stores it) */ c.closed = false; const j = await c.q.s.join(SPEC); if (!j.ok) sentence(j.advice); return j; }, after: restored, true: ['restore-unfinished', 'state-missing'] },
  { name: 'takeOver', prep: async (x) => {
    await x.start(); await wait(500); const d = new PayDevice(x.w.bank), q = await x.w.page(d, {}), b = await q.s.restoreBackup(null, x.w.code); assert.ok(b.ok, b.advice.code); const j = await q.s.join(SPEC); assert.ok(j.ok); if (j.ok) q.c = j.contract; assert.equal((await x.a.press(x.w, q, 1)).ok, true); await wait(500); q.s.stop();
    return { q: x.p, text: null, code: x.w.code, key: await x.key(q), over: true };
  }, run: (_x, c) => c.q.s.takeOver(), after: restored, true: ['changed-elsewhere'] },
  { name: 'undoChange', prep: async (x) => { await x.start(); { const v = x.p.s.vault.forContract(SPEC.contractAddress); await v.get(SPEC.privateStateId!); await v.set(SPEC.privateStateId!, { votes: 1, secret: 's' }); } }, run: async (x) => { try { return { ok: true, undone: await x.p.s.undoChange(SPEC) }; } catch (e: any) { return { ok: false, undone: undefined, error: e }; } }, after: async (x, r) => {
    x.calm(); const here = (await x.secret()).votes; assert.ok(here === 0 || here === 1); if (r.undone !== undefined) assert.equal(here, r.undone ? 0 : 1, `it said ${r.undone}`); assert.notEqual(r.undone, false, 'it said that there is nothing to put back');
    x.p = await x.w.again(x.p); assert.equal((await x.secret()).votes, here, 'after a reload'); if (here === 1) { assert.equal(await x.p.s.undoChange(SPEC), true, 'once more'); assert.equal((await x.secret()).votes, 0); }
  } },
  { name: 'forgetBackup', prep: async (x) => { await x.start(); await x.press(); await wait(500); }, run: async (x) => { const a = await x.p.s.forgetBackup(); return { ok: a.code === 'backup-forgotten', advice: a }; }, after: async (x, r) => {
    x.calm(); const there = x.w.p.shelf.data.size; if (r.ok) assert.equal(there, 0, 'forgotten, and it is there'); else { const a = await x.p.s.forgetBackup(); assert.ok(a.code === 'backup-forgotten' || (a.code === 'backup-not-found' && !x.w.p.shelf.data.size), `once more: ${a.code}`); assert.equal(x.w.p.shelf.data.size, 0); }
    await x.end();
  } },
  { name: 'setUpBackup', prep: async (x) => { x.p = await x.w.page(undefined, {}); await x.a.prep(x.w, x.p, true); }, run: (x) => x.p.s.setUpBackup(), after: async (x, r) => { x.calm(); if (r.ok) assert.ok(x.w.p.shelf.text, 'said to be ready, and nothing is there'); x.w.code = await x.w.p.ready(x.p.s); await getsOn(x, { ok: false, opened: true }); } },
  // ---- what two of the rules have to do with each other (docs/fixes/merge3.md)
  // I344: the app as it was before is open beside this page and has sent this very request: under way, or done and gone from its journal
  ...(['under way', 'done'] as const).map((is): Op => ({ name: `press beside the old app, ${is}`, row: 'call', prep: async (x) => {
    x.p = await x.w.page(undefined, {}); x.w.code = await x.w.p.ready(x.p.s); const o = await oldAppOf(x, KEY); await o.call('vote', [9n]); adopting(x, o); await x.a.prep(x.w, x.p, false); if (is === 'done') await o.call('reveal', [1n]); else await o.lose('reveal', [1n]);
  }, run: pressed, true: ['changed-elsewhere'], after: async (x, r) => { assert.equal(r.ok, false, 'it went a second time'); await wait(50); assert.equal(x.sum(), 1); x.calm(); const again = await pressed(x); assert.equal(again.ok, false); assert.equal(x.sum(), 1, 'at the next press'); } })),
  // I352: the same request in two tabs; the second one is told how the first one ended, also when the disk did not answer meanwhile, and gets on by what it hears
  ...['call', 'plain', 'batch', 'deploy', 'key', 'steps', 'pay'].map((row): Op => ({ name: `two tabs ${row}`, row, prep: async (x) => { await x.start(); const b = await x.w.page(x.p.d, {}); await x.a.prep(x.w, b, false); let go!: () => void; x.f.prove = new Promise<void>((r) => { go = r; }); const first = x.a.press(x.w, x.p, 1); await wait(20); return { b, go, first, n: b.s.rows.length }; },
    run: async (x, c) => { const r = await x.a.press(x.w, c.b, 1); c.go(); x.f.prove = undefined; const f = await c.first; if (f.advice) sentence(f.advice); await wait(400); return r; }, true: row === 'pay' ? ['previous-done', 'did-not-land' /* nothing of it went: after() counts */, 'wallet-refused' /* payRefused: "… or it was stopped right before it went" */] : ['previous-done'],
    after: async (x, r, { b, n }) => {if (CASE) console.log({ sum: x.sum(), a: x.p.s.rows.slice(-3), b: b.s.rows.slice(n), journal: (await (x.p.s.guard as any).pending()) });
      x.calm(); block(x.w.io); const its = () => b.s.rows.slice(n).filter((y: any) => y.advice.kind === 'show' && !y.cancel); if (r.status === 'waiting') { await until('', () => its().length > 0, 60_000).catch(() => expire(x.w.io)); /* (handed over or not, nobody knows, and it is not there: until its time is over) */ await until('the second tab hears how it ended', () => its().length > 0, 600_000); }
      let again = its().at(-1)?.sendAgain ?? r.sendAgain; for (let k = 0; k < 4 && again; k++) { const q = await x.a.press(x.w, b, 1); assert.ok(x.a.count(x.w, 1).every((c) => c <= 1), `in effect ${x.a.count(x.w, 1)} times`); if (q.ok) break; block(x.w.io); again = q.sendAgain; } assert.ok(x.a.count(x.w, 1).every((c) => c <= 1), `in effect ${x.a.count(x.w, 1)} times`);
    } })),
  // I343: stopped by its row while it waits for the wallet, and pressed once more
  ...['call', 'key', 'deploy'].map((row): Op => ({ name: `cancel ${row}`, row, prep: async (x) => { x.a = { ...x.a, timing: { ...x.a.timing, stallMs: 30 } }; await x.start(); x.f.window = new Promise(() => {}); }, run: async (x) => { const r = pressed(x); let over = false; void r.then(() => { over = true; }, () => { over = true; }); for (let k = 0; k < 6 && !over; k++) { if (k === 3) arm = undefined; await Promise.race([r, x.cancel()]); await Promise.race([r, wait(1_000)]); } /* (cancelAgain: "press cancel once more") */ return r; }, true: ['cancelled', 'cancel-too-late'],
    after: async (x, r) => { x.calm(); await wait(50); if (r.status === 'cancelled') assert.equal(x.sum(), 0, 'cancelled, and it went'); await getsOn(x, r); } })),
  // I356: the app removed the state and the key; the button of join(), and the file
  ...(['the button', 'the file'] as const).map((by): Op => ({ name: `bring back by ${by}`, row: 'call', prep: async (x) => {
    await x.start(); assert.ok((await x.press()).ok); await wait(120); const m = await x.p.s.makeBackup(); assert.ok(m.ok); const key = await x.key(), text = await (m as any).file.text(); await x.p.s.vault.getSigningKey(SPEC.contractAddress as any); await x.p.s.vault.clearAll(); await x.p.s.vault.removeSigningKey(SPEC.contractAddress as any); await wait(20); await x.again({ attach: false }); return { key, text, code: (m as any).code };
  }, run: async (x, c) => { const j: any = by === 'the button' ? await x.p.s.join(SPEC) : await x.p.s.restoreBackup(c.text, c.code); if (j.advice) sentence(j.advice); if (by === 'the button' && j.acknowledge) await j.acknowledge(); return j; }, true: ['state-missing'],
    after: async (x, _r, c) => { x.calm(); if (await x.secret().catch(() => null)) assert.equal(await x.key().catch(() => null), c.key, 'the state is back without its signing key: the next join() draws another one'); let j: any = await x.p.s.join(SPEC); if (!j.ok && j.acknowledge) { await j.acknowledge(); j = await x.p.s.join(SPEC); } if (!j.ok) { const b = await x.p.s.restoreBackup(c.text, c.code); assert.ok(b.ok, b.advice.code); j = await x.p.s.join(SPEC); } assert.ok(j.ok, j.advice?.code); x.p.c = j.contract; assert.equal((await x.secret()).votes, 1); assert.equal(await x.key(), c.key, 'the signing key is another one'); await x.follow(x.p, 2); await x.end(x.p, 1, 2); } })),
  { name: 'press with a folder', prep: async (x) => { x.w.paper = new Paper(); await x.start(); }, run: pressed, after: getsOn },
];
const CUT = Number(process.env.CUT ?? 9);
/** The same again brings it here: the state, and the key it had, never another one. */
async function restored(x: S, r: any, c: any) {
  if (c.closed) c.q = await x.w.again(c.q); x.calm(); const { q } = c as { q: Page }; let p = q; const drawn = await x.key(p); if (drawn !== null) assert.equal(drawn, c.key, 'another signing key is on the device');
  if (!r.ok || r.advice?.code === undefined) { const b = c.over ? await p.s.takeOver() : await p.s.restoreBackup(c.text, c.code); assert.ok(b.ok, `once more: ${b.advice.code} ${b.advice.text}`); }
  p = await x.w.again(p); const j = await p.s.join(SPEC); assert.ok(j.ok, `join after it: ${(j as any).advice?.code}`); if (j.ok) p.c = j.contract; assert.equal((await x.secret(p))?.votes, 1, 'the state of the backup'); assert.equal(await x.key(p), c.key, 'the signing key is another one');
  x.p = p; for (let k = 0; k < 4; k++) { const n = await x.a.press(x.w, p, 2); if (n.ok) break; if (CASE) console.log(k, codeOf(n), n.advice.text, n.error, p.s.texts); sentence(n.advice); if (n.advice.first === 'takeOver') { const t = await p.s.takeOver(); assert.ok(t.ok, `takeOver: ${t.advice.code}`); } else if (n.advice.first === 'backup' || n.advice.code === 'backup-first') await x.w.p.ready(p.s); assert.ok(k < 3, `a request after it: ${codeOf(n)}`); } assert.deepEqual(x.a.count(x.w, 2), [1]);
}

// ---------------------------------------------------------------- what may be said while a disk does not answer: that, or what is so. Everything else is a verdict from nothing.
const TRUE = new Set(['ok', 'saved', 'not-sent', 'not-sent-yet', 'checking', 'offline', 'previous-call-open', 'previous-call-stopped', 'unknown', 'join-failed', 'start-failed', 'storage-unavailable', 'backup-failed', 'restore-failed', 'restore-unfinished', 'backup-behind', 'auto-backup-paused', 'backup-missing', 'backup-stale',
  'backup-first', 'restored', 'backup-made', 'backup-same', 'backup-older', 'authority-replaced', 'backup-store-unreachable', 'backup-forgotten', 'backup-ready', 'noStorage', 'deployed', 'authority-checking', 'copyFailed', 'storeFailed', 'backupHeld']);
/** Only true where that very place is the one that fails. */
const ONLY_OF: Record<string, string> = { 'backup-store-unreachable': 'backups', copyFailed: 'copies' };
const said = (r: any): string[] => (r?.threw ? [] : r?.advice ? [r.advice.code] : []);
const bad = { all: [] as string[], push(x: string) { this.all.push(x); if (this.all.length <= 60) console.log('WRONG', x); }, get length() { return this.all.length; } }, codes = new Map<string, number>(), counts = new Map<string, number>(); let cases = 0;
async function one(op: Op, a: Arm, name: string): Promise<boolean> {
  if (process.env.TRACE === '2') console.log('  ', name);
  const x = new S(act(op.row ?? 'call')); let r: any, stage = 'before', told: string[] = [];
  try {
    const c = await op.prep(x); await wait(50); const from = x.p?.s.rows.length ?? 0; if (x.p) x.p.s.texts.length = 0; stage = 'while it fails'; hits = i = 0; arm = a;
    r = await Promise.race([op.run(x, c).catch((e) => { const said = (e as any).advice?.code ?? (e as any).said; if ((e as any).advice) sentence((e as any).advice); return { ok: false, threw: e, ...(said ? { advice: { code: said, text: (e as any).advice?.text } } : {}) }; }), wait(900_000).then(() => ({ threw: new Error('no answer') }))]); arm = undefined; if (!hits) { x.w.stop(); return false; }
    cases++; told = [r.advice?.code, ...(x.p && !op.name.startsWith('open') ? x.heard(x.p, from) : x.p ? [...x.p.s.recovered.map((y) => y.advice.code), ...x.heard(x.p)] : [])].filter(Boolean);
    if (CASE) console.log({ said: r.advice ? codeOf(r) : r, text: r.advice?.text, error: r.error ?? r.threw, told });
    for (const t of told) codes.set(t, (codes.get(t) ?? 0) + 1); for (const t of told) assert.ok(TRUE.has(t) || op.true?.includes(t), `said "${t}"`); for (const t of told) if (ONLY_OF[t]) assert.equal(ONLY_OF[t], a.place, `said "${t}", and what failed is ${a.place}`);
    if (r.threw && !r.advice) throw r.threw; if (r.threw) r = { ...r, threw: op.name.startsWith('open') ? r.threw : undefined };
    stage = 'after'; await op.after(x, r, c);
  } catch (e: any) { arm = undefined; bad.push(`${name}: ${stage}: ${String(e?.message ?? e).split('\n')[0].slice(0, 260)}${r ? ` (said ${r.advice?.code ?? (r.ok ? 'ok' : r.threw?.message)})` : ''}`); if (CASE) console.log(e); }
  x.w.stop(); return true;
}
/** Of the many n so few are drawn, by the seed: one from each of that many equal parts. */
const rand = (s: string) => { let h = 2166136261 ^ SEED; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); h ^= h >>> 16; return (h >>> 0) / 2 ** 32; };
const HOWS: [Arm['kind'], How][] = [['read', 'once'], ['read', 'while'], ['read', 'on'], ['write', 'once'], ['write', 'on'], ['write', 'after'], ...(NODE ? [['write', 'short'] as [Arm['kind'], How]] : [])];
const PLACES = NODE ? ['journal', 'copies', 'locks', 'backups', 'store', 'other'] : ['journal', 'list', 'store', 'copies', 'backups'], began = Date.now();
// RESUME=<file>: the whole sweep in parts. What was done is written there, and the next run goes on behind it; BUDGET=<seconds> ends a part.
const RESUME = process.env.RESUME, BUDGET = Number(process.env.BUDGET ?? Infinity), done = new Map<string, number>(); if (RESUME && fs.existsSync(RESUME)) for (const l of fs.readFileSync(RESUME, 'utf8').split('\n')) { const [b, n] = l.split('\t'); if (b) done.set(b, Number(n)); }
const mark = (b: string, n: number) => { if (RESUME) { done.set(b, n); fs.appendFileSync(RESUME, `${b}\t${n}\n`); } };
const t0 = process.hrtime.bigint(), secs = () => Number(process.hrtime.bigint() - t0) / 1e9;
/** Each of these went wrong on the code before the rule it stands for (docs/fixes/k-io.md), and they are always run. The others are drawn. */
const PINNED = NODE ? ['press call | journal write short | 7', 'open plain | journal write short | 1', 'joinAsNew | journal write once | 10', 'setUpBackup | journal read on | 0', 'press plain | locks write on | 57', 'press plain | locks write after | 159', 'press deploy | locks write on | 814', 'open batch | locks write on | 613',
    'two tabs call | store read while | 1', 'two tabs call | locks write on | 1125', 'two tabs pay | locks write on | 495', 'press steps | locks write on | 933', 'press steps | locks read while | 3']
  : ['open call | journal read on | 1', 'open batch | journal read once | 5', 'exportBackup | list read on | 1', 'join after a restore that was cut off | store read once | 96', 'join after a restore that was cut off | store read once | 100', 'join after a restore that was cut off | store read while | 97', 'open after a power cut call | copies read on | 1', 'open after a power cut key | copies read once | 2',
    'restore from the store | store read on | 147', 'takeOver | store read once | 7', 'undoChange | store read on | 10', 'forgetBackup | store read once | 1', 'forgetBackup | store write after | 0', 'setUpBackup | store read once | 75', 'setUpBackup | store write on | 14', 'restoreBackup | store write after | 13',
    // found through the merge (docs/fixes/merge3.md)
    'press beside the old app, done | store read once | 4', 'two tabs call | list read on | 15', 'two tabs steps | store read while | 491', 'two tabs pay | store read on | 5', 'bring back by the button | store write once | 3', 'press steps | store write on | 50'];
/** Without a word about it: so many rows, one n of each. */
const DRAWN = !ALL && !CASE && !ONLY && process.env.FEW === undefined && !process.env.COUNT ? Number(process.env.DRAWN ?? (NODE ? 150 : 700)) : 0;
if (!CASE && !ONLY && !RESUME && !process.env.COUNT) for (const c of PINNED) { const [name, by, n] = c.split(' | '), [place, kind, how] = by.split(' '); await one(OPS.find((o) => o.name === name)!, { place, kind, how, n: Number(n) } as Arm, c); }
const all_ = OPS.flatMap((op) => PLACES.flatMap((p) => HOWS.map(([k, h]) => `${op.name} | ${p} ${k} ${h}`))), rows_ = DRAWN ? new Set(all_.sort((a, b) => rand(a) - rand(b)).slice(0, DRAWN)) : undefined;
let left = false; const many_ = new Map<Op, Map<string, number>>();
for (const op of OPS) for (const place of PLACES) for (const [kind, how] of HOWS) {
  const base = `${op.name} | ${place} ${kind} ${how}`; if (CASE ? !CASE.startsWith(`${base} |`) : !(ONLY.startsWith('^') ? base.startsWith(ONLY.slice(1)) : base.includes(ONLY)) || (rows_ && !rows_.has(base))) continue;
  if (process.env.SKIP && new RegExp(process.env.SKIP).test(base)) continue;
  if (CASE) { await one(op, { place, kind, how, n: Number(CASE.split('|')[2]) }, CASE); continue; }
  if (done.get(base) === Infinity) continue; if (secs() > BUDGET) { left = true; break; }
  // how many there are: one run of it in which none fails, for all its rows
  if (!many_.has(op)) { const x = new S(act(op.row ?? 'call')); tally = new Map(); try { const c = await op.prep(x); await wait(50); arm = { place: '', kind: 'read', how: 'once', n: Infinity }; await op.run(x, c); } catch (e) { bad.push(`${op.name}: without a fault: ${String((e as Error).message).slice(0, 200)}`); } finally { many_.set(op, tally); tally = undefined; arm = undefined; x.w.stop(); } }
  const many = many_.get(op)!.get(`${place} ${kind}`) ?? 0;
  if (process.env.COUNT) { counts.set(base, many); continue; }
  const drawn = ALL ? Array.from({ length: many + 40 }, (_, n) => n) : Array.from({ length: Math.min(FEW, many) }, (_, k, of = Math.min(FEW, many)) => Math.floor((k + rand(`${base} ${k}`)) * many / of));
  let ran = 0; for (const n of drawn) { if (n <= (done.get(base) ?? -1)) { ran++; continue; } if (secs() > BUDGET) { left = true; break; } mark(base, n); if (await one(op, { place, kind, how, n }, `${base} | ${n}`)) ran++; else if (ALL) break; }
  if (!left) mark(base, Infinity);
  if (many) counts.set(base, ran); if ((ALL || process.env.TRACE) && many) console.log(`${base}: ${ran} of ${many} (${secs().toFixed(0)} s, ${bad.length} wrong)`);
}
if (process.env.COUNT) { for (const [k, v] of counts) console.log(v, k); process.exit(0); }
void began; void edit; void OTHER; void PLAIN;
if (left) console.log('to be continued');
if (!CASE) console.log(`${side}: ${cases} cases in ${counts.size} rows, ${secs().toFixed(0)} s; said: ${[...codes].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}`);
if (bad.length) { console.log(`${bad.length} wrong`); process.exit(1); }
console.log('ok I332-I338: a read or a write that failed is no verdict'); process.exit(0);
