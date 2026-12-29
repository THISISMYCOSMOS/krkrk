// For test/stress/chaos.ts --node: the same people and the same stories, with startCallGuardNode() over real folders (tmpfs). A device is a folder, a "tab" is a process that works in
// it: its own journals, copies, Level databases and file locks, as start/node.ts makes them. Every fs call of a process goes through here: there it can fail (EIO, EACCES, EMFILE,
// ENOSPC), do half of what it was asked (a short write), find the folder gone for a while, or be the last thing that process did. A dead process touches no file any more: what it had
// open is closed, and its locks stay lying there. What only real processes have (the open database that says who lives, SIGKILL) is in node-kill.ts.
import '../virtual-clock.ts';
import '../virtual-level.ts';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { Level } from 'level';
import { Box, here, now, side, Tab, wait, World, type Person } from './world.ts';

process.removeAllListeners('warning'); process.on('warning', () => {}); // (one disk for all, and each start says so)
const SHM = '/dev/shm', real: any = { ...fs }, ALL: string = real.mkdtempSync(path.join(real.existsSync(SHM) ? SHM : '/tmp', 'cg-chaos-')); process.on('exit', () => { try { real.rmSync(ALL, { recursive: true, force: true }); } catch { /* in use */ } });
let made = 0; const folder = (what: string) => { const f = path.join(ALL, `${what}-${++made}`); real.mkdirSync(f); return f; };

// ---------------------------------------------------------------- the disk
export const NODE_PLACES = ['store', 'journal', 'copies', 'locks', 'shelf', 'root'] as const;
type Kind = 'read' | 'write'; interface Undo { dir: string; back(): void }
interface Disk { dir: string; undo: Undo[]; /** Written and not fsynced. */ loose: Set<string>; lines: Set<string>; closing: Promise<unknown>[] }
const disks = new WeakMap<Box, Disk>(), diskOf = (b: Box) => disks.get(b)!, bases = new WeakMap<Tab, Set<any>>();
/** A folder of backups, as the judge and the sync program look at it: past every fault, and no name that is not a whole file. */
export class Files extends Map<string, string> {
  dir = folder('backups'); private names() { return (real.readdirSync(this.dir) as string[]).filter((f) => !f.endsWith('.tmp')); }
  get(k: string) { try { return real.readFileSync(path.join(this.dir, k), 'utf8') as string; } catch { return undefined; } } has(k: string) { return real.existsSync(path.join(this.dir, k)); } set(k: string, v: string) { if (!this.dir) return this; const t = path.join(this.dir, `.${k}.sync.tmp`); real.writeFileSync(t, v); real.renameSync(t, path.join(this.dir, k)); return this; }
  delete(k: string) { if (!this.has(k)) return false; real.rmSync(path.join(this.dir, k)); return true; } get size() { return this.names().length; }
  keys(): any { return this.names()[Symbol.iterator](); } values(): any { return this.names().map((k) => this.get(k)!)[Symbol.iterator](); } entries(): any { return this.names().map((k) => [k, this.get(k)!])[Symbol.iterator](); } [Symbol.iterator](): any { return this.entries(); } forEach(f: any) { for (const [k, v] of this.entries()) f(v, k, this); }
}
const fds = new Map<number, string>(), DEAD = () => new Error('this process is dead');
const placeOf = (f: string) => { const m = /\/(journal|deploys|payments|copies|locks|level)(?=\/|$)/.exec(f.slice(ALL.length)); return f.startsWith(`${ALL}/backups-`) ? 'shelf' : !m ? 'root' : m[1] === 'level' ? 'store' : m[1] === 'copies' || m[1] === 'locks' ? m[1] : 'journal'; };
const err = (code: string, call: string, f: string) => Object.assign(new Error(`${code}: ${({ EIO: 'i/o error', EACCES: 'permission denied', EMFILE: 'too many open files', ENOSPC: 'no space left on device', ENOENT: 'no such file or directory', EROFS: 'read-only file system', ESTALE: 'stale file handle' } as any)[code]}, ${call} '${f}'`), { code, syscall: call, path: f, errno: -5 });
const OPENS = new Set(['open', 'readdir']);
/** What goes wrong at this call: an error before it, after it, or half of it. */
function wrongOf(tab: Tab, f: string, kind: Kind, call: string): { code: string; after?: true } | 'short' | undefined {
  const w = tab.world, place = placeOf(f); if (w.healed) return undefined;
  if (place === 'shelf') { const p = tab.box.paper; if (p.permission !== 'granted') return { code: 'EACCES' }; if (p.away || p.broken === 'loses') return { code: 'ENOENT' }; if (p.broken === 'hangs') return { code: 'ESTALE' }; if (kind === 'write' && p.broken === 'full' && call !== 'unlink') return { code: 'ENOSPC' }; if (kind === 'write' && p.broken === 'write') return { code: 'EROFS' }; }
  else { if (w.on('io-gone', tab)) return { code: 'ENOENT' }; if (kind === 'write' && call !== 'unlink' && w.take('disk-full', tab)) return { code: 'ENOSPC' }; }
  if (OPENS.has(call) && w.take('io-emfile', tab, place)) return { code: 'EMFILE' };
  if (kind === 'write' && w.take('io-eacces', tab, place)) return { code: 'EACCES' };
  if (kind === 'read' && w.take('io-read', tab, place)) return { code: 'EIO' }; if (kind === 'write' && w.take('io-write', tab, place)) return { code: 'EIO' }; if (kind === 'write' && w.take('io-after', tab, place)) return { code: 'EIO', after: true };
  if (call === 'write' && w.take('io-short', tab, place)) return 'short'; return undefined;
}
/** One call: whoever makes it may die before it. */
function call<T>(name: string, kind: Kind, f: string, run: (short: boolean) => T): T {
  const tab = here.getStore()?.tab; if (!tab || !f.startsWith(ALL)) return run(false); if (tab.dead) throw DEAD();
  const w = tab.world; if (!w.healed) { tab.steps++; const at = `fs ${placeOf(f)} ${name}`; if (--tab.killIn <= 0 || (tab.killAt && at.includes(tab.killAt.what) && --tab.killAt.nth <= 0)) { w.hit('kill', tab); w.say(`(it dies at ${at} ${path.basename(f).slice(0, 60)})`); tab.kill(); throw DEAD(); } }
  const x = wrongOf(tab, f, kind, name); if (w.trace && x) w.say(`   ${name} ${f.slice(ALL.length)}: ${x === 'short' ? x : x.code}`); if (x && x !== 'short' && !x.after) throw err(x.code, name, f); const r = run(x === 'short'); if (x && x !== 'short') { if (name === 'open') { try { real.closeSync(r); fds.delete(r as any); } catch { /* */ } } throw err(x.code, name, f); } return r;
}
const mine = (): Disk | undefined => { const t = here.getStore()?.tab; return t && disks.get(t.box); }, textOf = (f: string): Buffer | null => { try { return real.readFileSync(f); } catch { return null; } }, KEEP = /\.tmp$/;
/** The name `f` was given or taken: until its folder is synced a power cut takes that back. */
const named = (f: string, was: Buffer | null) => { const d = mine(); if (d && !KEEP.test(f)) d.undo.push({ dir: path.dirname(f), back: () => { if (was === null) real.rmSync(f, { force: true }); else real.writeFileSync(f, was); } }); };
const F = fs as any, S = String;
F.existsSync = (f: any) => { if (!S(f).startsWith(ALL)) return real.existsSync(f); try { return call('stat', 'read', S(f), () => real.existsSync(f)); } catch (e: any) { if (e?.message === 'this process is dead') throw e; return false; } }; // (as Node does: whatever the error)
F.statSync = (f: any, o: any) => call('stat', 'read', S(f), () => real.statSync(f, o)); F.realpathSync = (f: any, o: any) => call('realpath', 'read', S(f), () => real.realpathSync(f, o)); F.readdirSync = (f: any, o: any) => call('readdir', 'read', S(f), () => real.readdirSync(f, o));
F.readFileSync = (f: any, o: any) => (typeof f === 'number' ? real.readFileSync(f, o) : call('open', 'read', S(f), () => real.readFileSync(f, o)));
F.mkdirSync = (f: any, o: any) => call('mkdir', 'write', S(f), () => real.mkdirSync(f, o)); F.cpSync = (a: any, b: any, o: any) => call('open', 'read', S(a), () => real.cpSync(a, b, o)); F.utimesSync = (f: any, ...a: any[]) => call('utime', 'write', S(f), () => real.utimesSync(f, ...a));
F.writeFileSync = (f: any, t: any, o: any) => (typeof f === 'number' ? real.writeFileSync(f, t, o) : call('open', 'write', S(f), () => { real.writeFileSync(f, t, o); mine()?.loose.add(S(f)); }));
F.openSync = (f: any, how: any = 'r', mode: any) => call('open', how === 'r' ? 'read' : 'write', S(f), () => { const fd = real.openSync(f, how, mode); if (S(f).startsWith(ALL)) { fds.set(fd, S(f)); if (how !== 'r') mine()?.loose.add(S(f)); } return fd; });
F.closeSync = (fd: number) => { fds.delete(fd); real.closeSync(fd); };
F.writeSync = (fd: number, b: any, off = 0, ...rest: any[]) => { const f = fds.get(fd); return f === undefined ? real.writeSync(fd, b, off, ...rest) : call('write', 'write', f, (short) => (short && !rest.length && b.length - off > 1 ? real.writeSync(fd, b, off, (b.length - off) >> 1) : real.writeSync(fd, b, off, ...rest))); };
F.fsyncSync = (fd: number) => { const f = fds.get(fd); if (f === undefined) return real.fsyncSync(fd); return call('fsync', 'write', f, () => { const d = mine(); if (d) { d.loose.delete(f); d.undo = d.undo.filter((u) => u.dir !== f); } }); };
F.renameSync = (a: any, b: any) => call('rename', 'write', S(b), () => { const dir = !S(b).startsWith(ALL) || real.statSync(a).isDirectory(), was = dir ? null : textOf(b); real.renameSync(a, b); if (dir) return; const d = mine(); if (d) { if (d.loose.delete(S(a))) d.loose.add(S(b)); else d.loose.delete(S(b)); } named(S(b), was); if (placeOf(S(b)) === 'shelf') { const t = here.getStore()?.tab, x = textOf(b)?.toString(); if (t && x && !/"try":/.test(x)) t.box.who.shelf.past.push(x); } });
F.linkSync = (a: any, b: any) => call('link', 'write', S(b), () => { real.linkSync(a, b); const d = mine(); if (d) { if (d.loose.has(S(a))) d.loose.add(S(b)); const m = /\/q\/([0-9a-f]{32})\./.exec(S(b)); if (m) d.lines.add(m[1]); } named(S(b), null); });
F.unlinkSync = (f: any) => call('unlink', 'write', S(f), () => { const was = KEEP.test(S(f)) ? null : textOf(f); real.unlinkSync(f); mine()?.loose.delete(S(f)); if (was) named(S(f), was); });
F.rmSync = (f: any, o: any) => call('unlink', 'write', S(f), () => { const was = KEEP.test(S(f)) || o?.recursive ? null : textOf(f); real.rmSync(f, o); mine()?.loose.delete(S(f)); if (was) named(S(f), was); });
syncBuiltinESMExports();

// ---------------------------------------------------------------- the databases a process has open: the system closes them when it ends
for (const k of ['_open', '_close'] as const) { const was = (Level.prototype as any)[k]; (Level.prototype as any)[k] = function (...a: unknown[]) { const t = here.getStore()?.tab; if (t) { let s = bases.get(t); if (!s) bases.set(t, s = new Set()); if (k === '_open') s.add(this); else s.delete(this); } return was.apply(this, a); }; }
const levelErr = (what: string) => Object.assign(new Error(`IO error: 000005.log: ${what}`), { code: 'LEVEL_IO_ERROR' }), opened = (e: Error) => Object.assign(new Error('Database failed to open'), { code: 'LEVEL_DATABASE_NOT_OPEN', cause: e });
/** One operation of the official store: LevelDB works past the fs of Node, so its errors are made here, as it gives them. */
async function levelOp(tab: Tab, kind: Kind | 'open', run: () => any): Promise<any> {
  await tab.step('store'); const w = tab.world, slow = w.take('io-slow', tab, 'store'); if (slow) { await wait(slow.x!); if (tab.dead) await new Promise(() => {}); }
  const no = (what: string) => (kind === 'open' ? opened(levelErr(what)) : levelErr(what)); if (kind === 'open') { if (w.on('io-gone', tab)) throw no('No such file or directory'); if (w.take('io-emfile', tab, 'store')) throw no('Too many open files'); if (w.take('io-eacces', tab, 'store')) throw no('Permission denied'); }
  else { if (kind === 'read' && w.take('io-read', tab, 'store')) throw no('Input/output error'); if (kind === 'write') { if (w.take('disk-full', tab)) throw no('No space left on device'); if (w.take('io-write', tab, 'store')) throw no('Input/output error'); if (w.take('io-after', tab, 'store')) { await run(); throw no('Input/output error'); } } }
  const r = await run(); if (tab.dead && kind !== 'open' /* (it is closed at once, and waits for this) */) return new Promise(() => {}); return r;
}

// ---------------------------------------------------------------- who lives: here one process plays them all, so the harness says it (the rest of filelocks.ts is as it is)
const runs = new Map<string, Tab>(), runOf = new WeakMap<Tab, string>(), managers = new WeakMap<Tab, Map<string, any>>(); let runN = 0;
const run = (t: Tab) => { let r = runOf.get(t); if (!r) { runOf.set(t, r = (++runN).toString(16).padStart(32, '0')); runs.set(r, t); } return r; };
let locksIn: any; (globalThis as any)[Symbol.for('@proof-kit/call-guard/start:fileLocks')] = { // (each process has a lock manager of its own for a folder)
  get(dir: string) { const t = here.getStore()?.tab as Tab; if (!t) throw new Error('the harness: locks of nobody'); let m = managers.get(t); if (!m) managers.set(t, m = new Map()); let l = m.get(dir); if (!l) m.set(dir, l = locksIn(dir, { me: async () => run(t), isGone: async (r: string) => runs.get(r)?.dead ?? true })); return l; }, set() { /* made above */ },
};
({ locksIn } = await import('../../start/filelocks.ts')); const { startCallGuardNode, newRecoveryCode } = await import('../../start/node.ts');
const CODES = await Promise.all([0, 1, 2, 3].map(() => newRecoveryCode()));

side.node = {
  files: () => new Files(),
  box(b) {
    disks.set(b, { dir: folder('device'), undo: [], loose: new Set(), lines: new Set(), closing: [] }); if (codeOf(b.who)) { b.code = codeOf(b.who); if (!b.who.codes.length) b.who.codes = [b.code!]; }
  },
  dead(tab) { const d = disks.get(tab.box), s = [...bases.get(tab) ?? []]; if (d) for (const x of s) d.closing.push(here.run({ tab }, () => x.close()).catch(() => {})); },
  async cut(box, back) {
    const d = diskOf(box); await Promise.all(d.closing.splice(0)); for (const u of d.undo.splice(0).slice(-back).reverse()) try { u.back(); } catch { /* its folder is gone */ }
    for (const f of d.loose) try { if (!f.endsWith('.tmp')) real.truncateSync(f, 0); } catch { /* it is gone */ } d.loose.clear();
  },
  held(box) { const q = locksDir(box); if (!q) return []; return (real.readdirSync(q) as string[]).filter((f) => { const m = /\.(\d{14})\.exclusive\.([0-9a-f]{32})\./.exec(f), t = m && runs.get(m[2]); return !!t && !t.dead; }).map((f) => { try { return JSON.parse(real.readFileSync(path.join(q, f), 'utf8')).name; } catch { return f; } }); },
  leftover(box, x) { // files of locks that somebody else left there: a process that ended, or whoever made half a file
    const q = locksDir(box); if (!q) return; const l = [...diskOf(box).lines], h = l[x % Math.max(1, l.length)]; if (!h) return; const gone = 'f'.repeat(32), any = (++made).toString(16).padStart(32, 'a');
    const put = (f: string, t: string) => { try { real.writeFileSync(path.join(q, f), t, { flag: 'wx' }); } catch { /* it is held: then not */ } }, k = x % 5; if (k === 0) put(`${h}.gate`, ''); else if (k === 1) put(`${h}.gate`, '{"run":'); else if (k === 2) put(`${h}.gate`, JSON.stringify({ run: gone, n: any })); else if (k === 3) put(`${h}.00000000000001.exclusive.${gone}.${any}`, JSON.stringify({ name: 'left' })); else { put(`${h}.gate`, JSON.stringify({ run: gone, n: any })); put(`${h}.gate.${any}.brk`, JSON.stringify({ run: gone, n: `${any}b` })); }
  },
  text(box) { let all = ''; const walk = (d: string) => { for (const f of real.readdirSync(d, { withFileTypes: true })) { const at = path.join(d, f.name); if (f.isDirectory()) walk(at); else all += `${f.name}\n${real.readFileSync(at, 'latin1')}\n`; } }; walk(diskOf(box).dir); return all; },
  over(w) { for (const p of w.people) for (const b of p.boxes) { const d = diskOf(b); void Promise.all(d.closing).then(() => real.rmSync(d.dir, { recursive: true, force: true })).catch(() => {}); try { real.rmSync((b.paper.files as Files).dir, { recursive: true, force: true }); } catch { /* */ } } for (const [r, t] of runs) if (t.world === w) runs.delete(r); },
  async open(tab, opts, env) {
    const { box } = tab, { who } = box, d = diskOf(box); if (d.closing.length) await Promise.all(d.closing.splice(0)); const inTab = <A extends any[], R>(f: (...a: A) => R) => (...a: A): R => (here.getStore()?.tab === tab ? f(...a) : here.run({ tab }, () => f(...a)));
    const { journal: _j, deployJournal: _d, transferJournal: _t, copies: _c, liveness: _l, locks: _k, levelFactory: _f, password: _p, keys: _y, autoFile: _a, ...own } = env, { onBackupNeeded, ...rest } = opts;
    const stepped = async (what: string, f: () => any) => { await tab.step(what); const s = tab.world.take('io-slow', tab, 'journal'); if (s) { await wait(s.x!); if (tab.dead) await new Promise(() => {}); } const r = await f(); return tab.dead ? new Promise(() => {}) : r; };
    const journal = (j: any) => new Proxy(j, { get: (o, k) => ({ create: inTab((e: any) => stepped(`create ${e.phase}`, () => o.create(e))), put: inTab((e: any) => stepped(`put ${e.landed ? 'landed' : e.refused ? 'refused' : e.phase}`, () => o.put(e))), remove: inTab((...a: any[]) => stepped('remove', () => o.remove(...a))), get: inTab((x: string) => stepped('journal', () => o.get(x))), list: inTab(() => stepped('journal', () => o.list())) } as any)[k] ?? (typeof o[k] === 'function' ? o[k].bind(o) : o[k]) });
    const locks = (l: any) => ({ request: inTab((n: string, o: any, cb: any) => l.request(n, o, cb)), query: inTab(() => l.query()) }), code = codeOf(who);
    try {
      return await startCallGuardNode({ ...rest, dir: path.join(d.dir, 'data'), password: PASS, screen: false, ...(code ? { recoveryCode: code } : {}), ...(who.place === 'folder' ? { backupDir: (box.paper.files as Files).dir } : {}), ...(who.place === 'file' || !code ? { onBackupNeeded } : {}) } as any, { ...own, wrap: (m: any) => ({
        ...m, journal: journal(m.journal), deployJournal: journal(m.deployJournal), transferJournal: journal(m.transferJournal), locks: locks(m.locks), liveness: { ...m.liveness, me: () => ({ ...m.liveness.me(), run: run(tab) }), withLock: inTab((k: string, fn: any) => m.liveness.withLock(k, fn)) },
        copies: { get: inTab((k: string) => stepped('copies', () => m.copies.get(k))), kept: inTab((k: string) => stepped('copies', () => m.copies.kept(k))), put: inTab((...a: any[]) => stepped('copies', () => m.copies.put(...a))) },
        levelFactory: (db: string) => { const l = m.levelFactory(db); for (const [k, kind] of [['_open', 'open'], ['_get', 'read'], ['_getMany', 'read'], ['_put', 'write'], ['_del', 'write'], ['_batch', 'write'], ['_clear', 'write']] as const) { const was = l[k].bind(l); l[k] = inTab((...a: any[]) => levelOp(tab, kind, () => was(...a))); } const shut = l._close.bind(l); l._close = inTab((...a: any[]) => shut(...a)); return l; },
      }) } as any);
    } catch (e: any) { // the one refusal of the start that has no sentence of its own, and says it in its message
      if (!e?.advice && /^call-guard\/start\/node: backupDir .* cannot be (made|read now) /.test(e?.message) && e.cause) throw Object.assign(e, { advice: { kind: 'show', code: 'storage-unavailable', text: `${e.message}` } }); throw e;
    }
  },
};
const PASS = 'Stress-Test-Pass!x9Q', locksDir = (b: Box) => { const q = path.join(diskOf(b).dir, 'data', 'stress-call-guard@undeployed', 'locks', 'q'); return real.existsSync(q) ? q : undefined; };
/** Most programs have the code as a secret; by hand (a screen of the app) where the story says so, and where there is no place for the backups. */
function codeOf(who: Person): string | undefined { return who.place === 'file' || who.byScreen ? undefined : CODES[who.n % CODES.length]; }
void now; void World;
