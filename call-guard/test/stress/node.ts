// For test/stress/chaos.ts --node: the same people and the same stories, with startCallGuardNode() over real folders (tmpfs). A device is a folder, a "tab" is a process that works in
// it: its own journals, copies, Level databases and file locks, as start/node.ts makes them. Every fs call of a process goes through here: there it can fail (EIO, EACCES, EMFILE,
// ENOSPC), do half of what it was asked (a short write), find the folder gone for a while, or be the last thing that process did. A dead process touches no file any more: what it had
// open is closed, and its locks stay lying there. What only real processes have (the open database that says who lives, SIGKILL) is in node-kill.ts.
import '../virtual-clock.ts';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { AbstractIterator } from 'abstract-level';
import { Level } from 'level';
import { Box, here, now, side, Tab, wait, World, type Person } from './world.ts';

process.removeAllListeners('warning'); process.on('warning', () => {}); // (one disk for all, and each start says so)
const levelErr = (what: string) => Object.assign(new Error(`IO error: 000005.log: ${what}`), { code: 'LEVEL_IO_ERROR' });
/**
 * The files themselves. DISK=1: real ones, in a folder of /dev/shm. By default they are played in memory as Linux has them (the calls and the errors of them that the start path uses), since the
 * system's calls are half of the time of a story: test/stress/node-kill.ts and DISK=1 have the real ones.
 */
class Mem {
  dirs = new Map<string, Map<string, { data: Buffer; ms: number } | 'dir'>>([['/', new Map()]]); fds = new Map<number, { file: { data: Buffer; ms: number } | 'dir' }>(); fd = 1e6;
  no(code: string, call: string, f: string): never { throw err(code, call, f); } up = (f: string) => { const i = f.lastIndexOf('/'); return [i ? f.slice(0, i) : '/', f.slice(i + 1)] as const; };
  at(f: string) { if (this.dirs.has(f)) return 'dir' as const; const [d, n] = this.up(f); return this.dirs.get(d)?.get(n); } set(f: string, x: { data: Buffer; ms: number }, call: string) { const [d, n] = this.up(f), l = this.dirs.get(d); if (!l) this.no('ENOENT', call, f); if (l!.get(n) === 'dir') this.no('EISDIR', call, f); l!.set(n, x); }
  mkdirSync(f: string, o?: any) { if (this.dirs.has(f)) { if (o?.recursive) return undefined; this.no('EEXIST', 'mkdir', f); } const [d, n] = this.up(f); let first = f; if (!this.dirs.has(d)) { if (!o?.recursive) this.no('ENOENT', 'mkdir', f); first = this.mkdirSync(d, o) ?? f; } this.dirs.get(d)!.set(n, 'dir'); this.dirs.set(f, new Map()); return o?.recursive ? first : undefined; }
  existsSync(f: string) { return this.at(f) !== undefined; } statSync(f: string) { const x = this.at(f); if (!x) this.no('ENOENT', 'stat', f); return { dev: 1, mtimeMs: x === 'dir' ? 0 : (x as any).ms, isDirectory: () => x === 'dir', isFile: () => x !== 'dir', size: x === 'dir' ? 0 : (x as any).data.length }; } realpathSync(f: string) { if (!this.at(f)) this.no('ENOENT', 'realpath', f); return f; }
  readdirSync(f: string, o?: any) { const l = this.dirs.get(f); if (!l) this.no('ENOENT', 'scandir', f); return o?.withFileTypes ? [...l!].map(([name, x]) => ({ name, isDirectory: () => x === 'dir', isFile: () => x !== 'dir' })) : [...l!.keys()]; }
  readFileSync(f: string, o?: any) { const x = this.at(f); if (!x) this.no('ENOENT', 'open', f); if (x === 'dir') this.no('EISDIR', 'read', f); const how = typeof o === 'string' ? o : o?.encoding, { data } = x as any; return how ? data.toString(how) : Buffer.from(data); }
  writeFileSync(f: string, t: any, o?: any) { if (o?.flag === 'wx' && this.at(f)) this.no('EEXIST', 'open', f); this.set(f, { data: Buffer.from(t), ms: Date.now() }, 'open'); } truncateSync(f: string) { const x = this.at(f); if (!x || x === 'dir') this.no('ENOENT', 'open', f); (x as any).data = Buffer.alloc(0); }
  openSync(f: string, how: any = 'r') { let x = this.at(f); if (how === 'r') { if (!x) this.no('ENOENT', 'open', f); } else { if (how === 'wx' && x) this.no('EEXIST', 'open', f); this.set(f, x = { data: Buffer.alloc(0), ms: Date.now() }, 'open'); } this.fds.set(++this.fd, { file: x as any }); return this.fd; }
  writeSync(fd: number, b: any, off = 0, len?: number) { const x = this.fds.get(fd)!.file as any, y = (typeof b === 'string' ? Buffer.from(b) : b).subarray(off, len === undefined ? undefined : off + len); x.data = Buffer.concat([x.data, y]); return y.length; } fsyncSync() { /* kept by the harness: loose, undo */ } closeSync(fd: number) { this.fds.delete(fd); }
  renameSync(a: string, b: string) { const x = this.at(a); if (!x) this.no('ENOENT', 'rename', a); if (x === 'dir') { for (const [k, l] of [...this.dirs]) if (k === a || k.startsWith(`${a}/`)) { this.dirs.delete(k); this.dirs.set(b + k.slice(a.length), l); } const [d, n] = this.up(b); this.dirs.get(d)!.set(n, 'dir'); } else this.set(b, x as any, 'rename'); const [d, n] = this.up(a); if (a !== b) this.dirs.get(d)!.delete(n); }
  linkSync(a: string, b: string) { const x = this.at(a); if (!x || x === 'dir') this.no('ENOENT', 'link', a); if (this.at(b)) this.no('EEXIST', 'link', b); this.set(b, x as any, 'link'); } unlinkSync(f: string) { const x = this.at(f); if (!x) this.no('ENOENT', 'unlink', f); if (x === 'dir') this.no('EISDIR', 'unlink', f); const [d, n] = this.up(f); this.dirs.get(d)!.delete(n); }
  rmSync(f: string, o?: any) { const x = this.at(f); if (!x) { if (o?.force) return; this.no('ENOENT', 'rm', f); } if (x !== 'dir') return this.unlinkSync(f); if (!o?.recursive) this.no('EISDIR', 'rm', f); for (const k of [...this.dirs.keys()]) if (k === f || k.startsWith(`${f}/`)) this.dirs.delete(k); const [d, n] = this.up(f); this.dirs.get(d)!.delete(n); }
}
const SHM = '/dev/shm', DISK = !!process.env.DISK || process.env.LEVEL === 'disk', disk: any = { ...fs }, real: any = { ...fs }, ALL: string = DISK ? disk.mkdtempSync(path.join(disk.existsSync(SHM) ? SHM : '/tmp', 'cg-chaos-')) : '/cg-chaos'; if (DISK) process.on('exit', () => { try { disk.rmSync(ALL, { recursive: true, force: true }); } catch { /* in use */ } });
if (!DISK) { const m = new Mem() as any; m.mkdirSync(ALL); for (const k of Object.getOwnPropertyNames(Mem.prototype)) if (k.endsWith('Sync')) real[k] = (f: any, ...a: any[]) => (typeof f === 'number' ? f > 1e6 : String(f).startsWith(ALL)) ? m[k](f, ...a) : disk[k](f, ...a); }
let made = 0; const folder = (what: string) => { const f = path.join(ALL, `${what}-${++made}`); real.mkdirSync(f); return f; };

// ---------------------------------------------------------------- the disk
export const NODE_PLACES = ['store', 'journal', 'copies', 'locks', 'shelf', 'root'] as const;
type Kind = 'read' | 'write'; interface Undo { dir: string; back(): void; /** The name, and what it held before. */ f?: string; was?: Buffer | null }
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
function err(code: string, call: string, f: string) { const n = Error.stackTraceLimit; Error.stackTraceLimit = 0; /* (thousands of them) */ try { return failed(code, call, f); } finally { Error.stackTraceLimit = n; } }
function failed(code: string, call: string, f: string) { return Object.assign(new Error(`${code}: ${({ EIO: 'i/o error', EACCES: 'permission denied', EMFILE: 'too many open files', ENOSPC: 'no space left on device', ENOENT: 'no such file or directory', EROFS: 'read-only file system', EEXIST: 'file already exists', EISDIR: 'illegal operation on a directory', ESTALE: 'stale file handle' } as any)[code]}, ${call} '${f}'`), { code, syscall: call, path: f, errno: -5 }); }
/** What kind of file it is, so that a story can aim at one: of a name that is not given yet, with "half" behind it. */
export const fileOf = (f: string): string => { const n = path.basename(f), h = /^(.*)\.[0-9a-f-]{36}\.tmp$/.exec(n); if (h) return `${fileOf(h[1])} half`; const x = /\.(entry|copy|gate|brk|cgbackup)$/.exec(n)?.[1]; return x ? ({ brk: 'claim', cgbackup: 'backup' } as any)[x] ?? x : /^[0-9a-f]{32}\.\d{14}\./.test(n) ? 'ticket' : n === 'salt' || n === 'check' ? n : n.startsWith('stolen.') ? 'stolen' : n.startsWith('.probe-') ? 'probe' : n.endsWith('-aside.json') ? 'aside' : 'folder'; };
const OPENS = new Set(['open', 'readdir']);
/** What goes wrong at this call: an error before it, after it, or half of it. */
function wrongOf(tab: Tab, f: string, kind: Kind, call: string): { code: string; after?: true } | 'short' | undefined {
  const w = tab.world, place = placeOf(f), at = `fs ${place} ${call} ${fileOf(f)}`; if (w.healed) return undefined;
  if (place === 'shelf') { const p = tab.box.paper; if (p.permission !== 'granted') return { code: 'EACCES' }; if (p.away || p.broken === 'loses') return { code: 'ENOENT' }; if (p.broken === 'hangs') return { code: 'ESTALE' }; if (kind === 'write' && p.broken === 'full' && call !== 'unlink') return { code: 'ENOSPC' }; if (kind === 'write' && p.broken === 'write') return { code: 'EROFS' }; }
  else { if (w.on('io-gone', tab)) return { code: 'ENOENT' }; if (kind === 'write' && call !== 'unlink' && w.take('disk-full', tab)) return { code: 'ENOSPC' }; }
  if (OPENS.has(call) && w.take('io-emfile', tab, place, at)) return { code: 'EMFILE' };
  if (kind === 'write' && w.take('io-eacces', tab, place, at)) return { code: 'EACCES' };
  if (kind === 'read' && w.take('io-read', tab, place, at)) return { code: 'EIO' }; if (kind === 'write' && w.take('io-write', tab, place, at)) return { code: 'EIO' }; if (kind === 'write' && w.take('io-after', tab, place, at)) return { code: 'EIO', after: true };
  if (call === 'write' && w.take('io-short', tab, place, at)) return 'short'; return undefined;
}
let writes: ((tab: Tab, kind: Kind, at: string) => void) | undefined; /** For grid.ts: hears of every call. */ export const listen = (f: typeof writes) => { writes = f; };
/** One call: whoever makes it may die before it. */
function call<T>(name: string, kind: Kind, f: string, run: (short: boolean) => T): T {
  const tab = here.getStore()?.tab; if (!tab || !f.startsWith(ALL)) return run(false); if (tab.dead) throw DEAD();
  const w = tab.world; if (!w.healed) { tab.steps++; const at = `fs ${placeOf(f)} ${name} ${fileOf(f)}`; writes?.(tab, kind, at); if (--tab.killIn <= 0 || (tab.killAt && at.includes(tab.killAt.what) && --tab.killAt.nth <= 0)) { const cut = tab.killAt?.power; w.hit('kill', tab); if (cut) { w.hit('power', tab); w.say(`(the power goes at ${at})`); void tab.box.cut(cut); throw DEAD(); } w.say(`(it dies at ${at} ${path.basename(f).slice(0, 60)})`); tab.kill(); throw DEAD(); } }
  let x = wrongOf(tab, f, kind, name); if (x && x !== 'short' && (name === 'mkdir' || name === 'link') && ['ENOSPC', 'EROFS', 'EACCES'].includes(x.code) && real.existsSync(f)) x = undefined; /* (the system says that it is there before it says that) */ if (w.trace && x) w.say(`   ${name} ${f.slice(ALL.length)}: ${x === 'short' ? x : x.code}`); if (x && x !== 'short' && !x.after) throw err(x.code, name, f); const r = run(x === 'short'); if (x && x !== 'short') { if (name === 'open') { try { real.closeSync(r); fds.delete(r as any); } catch { /* */ } } throw err(x.code, name, f); } return r;
}
const mine = (): Disk | undefined => { const t = here.getStore()?.tab; return t && disks.get(t.box); }, textOf = (f: string): Buffer | null => { try { return real.readFileSync(f); } catch { return null; } }, KEEP = /\.tmp$|\/locks\//; /* (their folder is never synced) */ const away = (f: string, o: any) => { try { real.unlinkSync(f); } catch (e: any) { if (o?.recursive && e.code !== 'ENOENT') real.rmSync(f, o); else if (!o?.force || e.code !== 'ENOENT') throw e; } };
/** The name `f` was given or taken: until its folder is synced a power cut takes that back. */
const named = (f: string, was: Buffer | null) => { const d = mine(); if (d && !KEEP.test(f)) d.undo.push({ f, was, dir: path.dirname(f), back: () => { if (was === null) real.rmSync(f, { force: true }); else real.writeFileSync(f, was); } }); };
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
F.renameSync = (a: any, b: any) => call('rename', 'write', S(b), () => { const dir = !S(b).startsWith(ALL) || (!S(a).endsWith('.tmp') && real.statSync(a).isDirectory()), was = dir || KEEP.test(S(b)) ? null : textOf(b); real.renameSync(a, b); if (dir) return; const d = mine(); if (d) { if (d.loose.delete(S(a))) d.loose.add(S(b)); else d.loose.delete(S(b)); } named(S(b), was); if (placeOf(S(b)) === 'shelf') { const t = here.getStore()?.tab, x = textOf(b)?.toString(); if (t && x && !/"try":/.test(x)) t.box.who.shelf.past.push(x); } });
F.linkSync = (a: any, b: any) => call('link', 'write', S(b), () => { real.linkSync(a, b); const d = mine(); if (d) { if (d.loose.has(S(a))) d.loose.add(S(b)); const m = /\/q\/([0-9a-f]{32})\./.exec(S(b)); if (m) d.lines.add(m[1]); } named(S(b), null); });
F.unlinkSync = (f: any) => call('unlink', 'write', S(f), () => { const was = KEEP.test(S(f)) ? null : textOf(f); real.unlinkSync(f); mine()?.loose.delete(S(f)); if (was) named(S(f), was); });
F.rmSync = (f: any, o: any) => call('unlink', 'write', S(f), () => { const was = KEEP.test(S(f)) || o?.recursive ? null : textOf(f); away(S(f), o); mine()?.loose.delete(S(f)); if (was) named(S(f), was); });
syncBuiltinESMExports();

// ---------------------------------------------------------------- the databases a process has open: the system closes them when it ends
/**
 * What LevelDB keeps of each folder. Its threads and its files are most of the time a story takes, so that part is played here (one opens it at a time, a write without sync is lost with the
 * power); all that start/files.ts and start/damage.ts do with it is as it is. LEVEL=disk: the real one. node-kill.ts has it always.
 */
const stores = new Map<string, { rows: Map<string, Buffer>; by?: object; tab?: Tab }>(), at = Symbol('store'), str = (k: any) => (typeof k === 'string' ? k : Buffer.from(k.buffer, k.byteOffset, k.length).toString()), buf = (v: any) => (typeof v === 'string' ? Buffer.from(v) : Buffer.from(v)), as = (v: Buffer | undefined, how: string) => (v === undefined ? undefined : how === 'utf8' ? v.toString() : v);
class Rows extends (AbstractIterator as any) {
  left: [string, Buffer][]; o: any; constructor(db: any, o: any, rows: Map<string, Buffer>) { super(db, o); this.o = o; const x = (k: string) => (o[k] === undefined ? undefined : str(o[k])), gt = x('gt'), gte = x('gte'), lt = x('lt'), lte = x('lte'); this.left = [...rows].filter(([k]) => (gt === undefined || k > gt) && (gte === undefined || k >= gte) && (lt === undefined || k < lt) && (lte === undefined || k <= lte)).sort((a, b) => (a[0] < b[0] ? -1 : 1)); if (o.reverse) this.left.reverse(); }
  row = ([k, v]: [string, Buffer]) => [this.o.keyEncoding === 'utf8' ? k : Buffer.from(k), as(v, this.o.valueEncoding)]; async _next() { const x = this.left.shift(); return x && this.row(x); } async _nextv(n: number) { return this.left.splice(0, n).map(this.row); } async _all() { return this.left.splice(0).map(this.row); } _seek(t: any) { const k = str(t); while (this.left.length && (this.o.reverse ? this.left[0][0] > k : this.left[0][0] < k)) this.left.shift(); }
}
if (process.env.LEVEL === 'disk') await import('../virtual-level.ts');
else {
  const P = Level.prototype as any, set = (db: any, k: string, v: Buffer | undefined, o: any) => { const { rows } = db[at], was = rows.get(k); if (!o?.sync) mine()?.undo.push({ dir: db.location, back: () => { if (was) rows.set(k, was); else rows.delete(k); } }); if (v) rows.set(k, v); else rows.delete(k); };
  Object.assign(P, {
    async _open(o: any) { const f = this.location; let s = stores.get(f); if (!s) { if (o.createIfMissing === false) throw levelErr(`${f}: No such file or directory`); stores.set(f, s = { rows: new Map() }); } if (s.by) throw Object.assign(new Error('Database failed to open'), { cause: Object.assign(new Error('already held by process'), { code: 'LEVEL_LOCKED' }) , code: 'LEVEL_LOCKED' }); s.by = this; s.tab = here.getStore()?.tab; this[at] = s; },
    async _close() { if (this[at]?.by === this) this[at].by = this[at].tab = undefined; }, async _get(k: any, o: any) { return as(this[at].rows.get(str(k)), o.valueEncoding); }, _getSync(k: any, o: any) { return as(this[at].rows.get(str(k)), o.valueEncoding); }, async _getMany(ks: any[], o: any) { return ks.map((k) => as(this[at].rows.get(str(k)), o.valueEncoding)); },
    async _has(k: any) { return this[at].rows.has(str(k)); }, async _hasMany(ks: any[]) { return ks.map((k) => this[at].rows.has(str(k))); }, async _put(k: any, v: any, o: any) { set(this, str(k), buf(v), o); }, async _del(k: any, o: any) { set(this, str(k), undefined, o); }, async _batch(ops: any[], o: any) { for (const x of ops) set(this, str(x.key), x.type === 'put' ? buf(x.value) : undefined, o); },
    async _clear(o: any) { for (const [k] of new (Rows as any)(this, { ...o, keyEncoding: 'utf8', valueEncoding: 'utf8' }, this[at].rows).left) set(this, k, undefined, { sync: true }); }, _iterator(o: any) { return new Rows(this, o, this[at].rows); },
  });
}
for (const k of ['_open', '_close'] as const) { const was = (Level.prototype as any)[k]; (Level.prototype as any)[k] = function (...a: unknown[]) { const t = here.getStore()?.tab; if (t?.dead && k === '_open') return Promise.reject(DEAD()); if (t) { let s = bases.get(t); if (!s) bases.set(t, s = new Set()); if (k === '_open') s.add(this); else s.delete(this); } return was.apply(this, a); }; }
const opened = (e: Error) => Object.assign(new Error('Database failed to open'), { code: 'LEVEL_DATABASE_NOT_OPEN', cause: e });
/** One operation of the official store: LevelDB works past the fs of Node, so its errors are made here, as it gives them. */
async function levelOp(tab: Tab, kind: Kind | 'open', run: () => any): Promise<any> {
  writes?.(tab, kind === 'write' ? 'write' : 'read', `store ${kind}`); await tab.step(`store ${kind}`); const w = tab.world, slow = w.take('io-slow', tab, 'store'); if (slow) { await wait(slow.x!); if (tab.dead) await new Promise(() => {}); }
  const no = (what: string) => (kind === 'open' ? opened(levelErr(what)) : levelErr(what)); if (kind === 'open') { if (w.on('io-gone', tab)) throw no('No such file or directory'); if (w.take('io-emfile', tab, 'store', `fs store ${kind}`)) throw no('Too many open files'); if (w.take('io-eacces', tab, 'store', `fs store ${kind}`)) throw no('Permission denied'); }
  else { if (kind === 'read' && w.take('io-read', tab, 'store', `fs store ${kind}`)) throw no('Input/output error'); if (kind === 'write') { if (w.take('disk-full', tab)) throw no('No space left on device'); if (w.take('io-write', tab, 'store', `fs store ${kind}`)) throw no('Input/output error'); if (w.take('io-after', tab, 'store', `fs store ${kind}`)) { await run(); throw no('Input/output error'); } } }
  const r = await run(); if (tab.dead && kind !== 'open' /* (it is closed at once, and waits for this) */) return new Promise(() => {}); return r;
}

// ---------------------------------------------------------------- who lives: here one process plays them all, so the harness says it (the rest of filelocks.ts is as it is)
const runs = new Map<string, Tab>(), runOf = new WeakMap<Tab, string>(), managers = new WeakMap<Tab, Map<string, any>>(); let runN = 0;
const run = (t: Tab) => { let r = runOf.get(t); if (!r) { runOf.set(t, r = (++runN).toString(16).padStart(32, '0')); runs.set(r, t); } return r; };
let locksIn: any; (globalThis as any)[Symbol.for('@proof-kit/call-guard/start:fileLocks')] = { // (each process has a lock manager of its own for a folder)
  get(dir: string) { const t = here.getStore()?.tab as Tab; if (!t) throw new Error('the harness: locks of nobody'); let m = managers.get(t); if (!m) managers.set(t, m = new Map()); let l = m.get(dir); if (!l) m.set(dir, l = locksIn(dir, { me: async () => run(t), isGone: async (r: string) => runs.get(r)?.dead ?? true })); return l; }, set() { /* made above */ },
};
({ locksIn } = await import('../../start/filelocks.ts')); const { startCallGuardNode, newRecoveryCode } = await import('../../start/node.ts');
const { InflightRegistry } = await import('../../src/inflight.ts');
const CODES = await Promise.all([0, 1, 2, 3].map(() => newRecoveryCode()));

// nothing here damages a file: whoever says so has taken a disk that did not answer for that (I332), and has put healthy data beside
const warn = process.emitWarning; (process as any).emitWarning = (x: any, o: any, ...a: any[]) => { const t = here.getStore()?.tab as Tab | undefined; if (o?.code === 'CALL_GUARD_DAMAGED' && t && !t.dead) t.world.wrong(`healthy files were called damaged and put beside: ${String(x).slice(0, 200)}`); else if (!t) (warn as any).call(process, x, o, ...a); };

side.node = {
  coins(tab) { return new InflightRegistry(path.join(diskOf(tab.box).dir, 'coins-in-use.json')); },
  files: () => new Files(),
  box(b) {
    disks.set(b, { dir: folder('device'), undo: [], loose: new Set(), lines: new Set(), closing: [] }); if (codeOf(b.who)) { b.code = codeOf(b.who); if (!b.who.codes.length) b.who.codes = [b.code!]; }
  },
  dead(tab) { const d = disks.get(tab.box), s = [...bases.get(tab) ?? []]; for (const x of stores.values()) if (x.tab === tab) x.by = x.tab = undefined; if (d && process.env.LEVEL === 'disk') for (const x of s) d.closing.push(here.run({ tab }, () => x.close()).catch(() => {})); },
  async cut(box, back) {
    const d = diskOf(box); await Promise.all(d.closing.splice(0)); for (const u of d.undo.splice(0).slice(-back).reverse()) try { u.back(); } catch { /* its folder is gone */ }
    for (const f of d.loose) try { if (!f.endsWith('.tmp')) real.truncateSync(f, 0); } catch { /* it is gone */ } d.loose.clear();
  },
  kept(box) { const files = box.paper.files as Files, d = diskOf(box), l = new Map(files.entries() as Iterable<[string, string]>); for (const u of [...d.undo].reverse()) if (u.f && u.dir === files.dir) { if (u.was) l.set(path.basename(u.f), u.was.toString()); else l.delete(path.basename(u.f)); } for (const k of l.keys()) if (d.loose.has(path.join(files.dir, k))) l.set(k, ''); return [...l.values()]; },
  held(box) { const q = locksDir(box); if (!q) return []; return (real.readdirSync(q) as string[]).filter((f) => { const m = /\.(\d{14})\.exclusive\.([0-9a-f]{32})\./.exec(f), t = m && runs.get(m[2]); return !!t && !t.dead && !f.endsWith('.tmp') /* (no lock: nothing reads it, I416) */; }).map((f) => { try { return `${JSON.parse(real.readFileSync(path.join(q, f), 'utf8')).name} (${f.slice(33, 47)})`; } catch { return f; } }); },
  leftover(box, x) { // files of locks that somebody else left there: a process that ended, or whoever made half a file
    const q = locksDir(box); if (!q) return; const l = [...diskOf(box).lines], gone = 'f'.repeat(32);
    const lie = (h: string, k: number) => {
      const any = (++made).toString(16).padStart(32, 'a'), put = (f: string, t: string) => { try { real.writeFileSync(path.join(q, f), t, { flag: 'wx' }); } catch { /* it is held: then not */ } };
      if (k === 0) put(`${h}.gate`, ''); else if (k === 1) put(`${h}.gate`, '{"run":'); else if (k === 2) put(`${h}.gate`, JSON.stringify({ run: gone, n: any })); else if (k === 3) put(`${h}.00000000000001.exclusive.${gone}.${any}`, JSON.stringify({ name: 'left' })); else { put(`${h}.gate`, JSON.stringify({ run: gone, n: any })); put(`${h}.gate.${any}.brk`, JSON.stringify({ run: gone, n: `${any}b` })); }
    };
    if (x < 0) for (const h of l) lie(h, -1 - x); /* (-1 to -5: that one, in every line) */ else if (l.length) lie(l[x % l.length], x % 5);
  },
  text(box) { let all = ''; const walk = (d: string) => { for (const f of real.readdirSync(d, { withFileTypes: true })) { const at = path.join(d, f.name); if (f.isDirectory()) walk(at); else all += `${f.name}\n${real.readFileSync(at, 'latin1')}\n`; } }; walk(diskOf(box).dir); for (const [f, s] of stores) if (f.startsWith(`${diskOf(box).dir}/`)) for (const [k, v] of s.rows) all += `${k}\n${v}\n`; return all; },
  over(w) { for (const p of w.people) for (const b of p.boxes) { const d = diskOf(b); void Promise.all(d.closing).then(() => { real.rmSync(d.dir, { recursive: true, force: true }); for (const f of stores.keys()) if (f.startsWith(`${d.dir}/`)) stores.delete(f); }).catch(() => {}); try { real.rmSync((b.paper.files as Files).dir, { recursive: true, force: true }); } catch { /* */ } } for (const [r, t] of runs) if (t.world === w) runs.delete(r); },
  async open(tab, opts, env) {
    const { box } = tab, { who } = box, d = diskOf(box); if (d.closing.length) await Promise.all(d.closing.splice(0)); const inTab = <A extends any[], R>(f: (...a: A) => R) => (...a: A): R => (here.getStore()?.tab === tab ? f(...a) : here.run({ tab }, () => f(...a)));
    const { journal: _j, deployJournal: _d, transferJournal: _t, copies: _c, liveness: _l, locks: _k, levelFactory: _f, password: _p, keys: _y, autoFile: _a, ...own } = env, { onBackupNeeded, ...rest } = opts;
    const stepped = async (what: string, f: () => any) => { await tab.step(what); const s = tab.world.take('io-slow', tab, 'journal'); if (s) { await wait(s.x!); if (tab.dead) await new Promise(() => {}); } const r = await f(); return tab.dead ? new Promise(() => {}) : r; };
    const journal = (j: any) => new Proxy(j, { get: (o, k) => ({ create: inTab((e: any) => { tab.world.wrote(tab, e); return stepped(`create ${e.phase}`, () => o.create(e)); }), put: inTab((e: any) => { tab.world.wrote(tab, e); return stepped(`put ${e.landed ? 'landed' : e.refused ? 'refused' : e.phase}`, () => o.put(e)); }), remove: inTab((...a: any[]) => stepped('remove', () => o.remove(...a))), get: inTab((x: string) => stepped('journal', () => o.get(x))), list: inTab(() => stepped('journal', () => o.list())) } as any)[k] ?? (typeof o[k] === 'function' ? o[k].bind(o) : o[k]) });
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
