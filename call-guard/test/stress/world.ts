// For test/stress/chaos.ts and load.ts: people with devices, each with tabs that live and die by themselves, over one chain that goes on by itself (chain.ts). The start path is run
// with the time limits it is shipped with, under the virtual clock. Every await of a tab that reaches the outside goes through do_(): there it can fail, wait, or be the last thing
// this tab did. A dead tab does nothing any more: what it was waiting for never answers, and the browser takes its locks away.
import '../virtual-clock.ts';
import { here as at } from './per-tab.ts';
import type { AsyncLocalStorage } from 'node:async_hooks';
import { createRequire } from 'node:module';
import { MemoryLevel } from 'memory-level';
import { startCallGuard, type Joined, type Recovery, type StartSession } from '../../start/index.ts';
import { IndexedDbJournalStore, MemoryJournalStore, type JournalStore } from '../../src/browser.ts';
import { SAY } from '../../start/advice.ts';
import { onceId } from '../../start/once.ts';
import { sameAccount } from '../../start/account.ts';
import { idbCopies, memoryCopies } from '../../start/copies.ts';
import type { KeptKey } from '../../start/place.ts';
import type { CopyStore, LockManagerLike } from '../../vault/index.ts';
import { Paper } from '../backup-first.fixture.ts';
import { pageLiveness } from '../deploy.fixture.ts';
import { Chain, graphql, hex32, type Tx } from './chain.ts';
import { onlyBalances } from '../../src/providers.ts';

export { hex32 };
// ---------------------------------------------------------------- the time, for each device its own
export interface Press { n: number; wish: string; feature: string; tab: Tab; at: number; txs: Tx[]; built: number; /** When this press gave something to the wallet: its own, or once more what was on its way before. */ handed: number[]; /** Another tab had the lock of a private state that this press asked for, and had taken it only a moment before (F899). */ met?: true }
export const here = at as AsyncLocalStorage<{ tab?: Tab; press?: Press; idb?: any }>;
const Real = globalThis.Date, off = () => here.getStore()?.tab?.box.clock ?? 0;
globalThis.Date = new Proxy(Real, { construct: (D, a, to) => (a.length ? Reflect.construct(D, a, to === globalThis.Date ? D : to) : new Real(Real.now() + off())), apply: () => new Real(Real.now() + off()).toString(), get: (D, k) => (k === 'now' ? () => Real.now() + off() : Reflect.get(D, k)) });
export const now = () => Real.now();
AbortSignal.timeout = (ms) => { const c = new AbortController(), t: any = setTimeout(() => c.abort(new DOMException('The operation was aborted due to timeout', 'TimeoutError')), ms); t.unref?.(); return c.signal; };
// a tab that stands still runs no timer until it goes on, and a dead one none at all
const timer = globalThis.setTimeout as any, every = globalThis.setInterval as any, drop = globalThis.clearTimeout as any;
Object.assign(globalThis, {
  setTimeout: (fn: any, ms?: number, ...a: unknown[]) => { const tab = here.getStore()?.tab; if (!tab) return timer(fn, ms, ...a); const fire = () => { if (tab.dead) return; if (tab.frozen > now()) t.later = timer(fire, tab.frozen - now()); else fn(...a); }, t = timer(fire, ms); return t; },
  setInterval: (fn: any, ms?: number, ...a: unknown[]) => { const tab = here.getStore()?.tab; if (!tab) return every(fn, ms, ...a); const t = every(() => { if (tab.dead) return drop(t); if (tab.frozen <= now()) fn(...a); }, ms); return t; },
  clearTimeout: (t: any) => { if (t?.later) drop(t.later); drop(t); }, clearInterval: (t: any) => drop(t),
});
export const wait = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });
export const NEVER = new Promise<never>(() => {});
const never = () => new Promise<never>(() => {});

// ---------------------------------------------------------------- what goes wrong
/** One thing that is wrong. d, b: the device and the tab it is for (-1: all). until: the time it is over. left: how often it still happens. p: which place. x: how much. */
export interface Fault { f: string; d: number; b: number; from: number; until: number; left: number; p?: string; x?: number; /** So many times it goes well first. */ skip?: number; /** Node: only at these calls (a piece of `fs <place> <call> <kind of file>`, see fileOf of node.ts). */ at?: string; /** Only for a process that came after one that died on that device. */ next?: true }
export const PLACES = ['store', 'journal', 'copies', 'keys', 'shelf'] as const;
export const api = (code: string, reason: string) => Object.assign(new Error(reason), { type: 'DAppConnectorAPIError', code, reason });
const node = (code: number, text: string) => Object.assign(new Error(`${code}: ${text}`), { name: 'RpcError', code });
export const NODE: Record<string, () => Error> = { 'node-1010': () => node(1010, 'Invalid Transaction: Custom error: 196'), 'node-1012': () => node(1012, 'Transaction is temporarily banned'), 'node-1013': () => node(1013, 'Transaction is already imported'), 'node-1014': () => node(1014, 'Priority is too low') };
const quota = () => Object.assign(new Error('the disk is full'), { name: 'QuotaExceededError' }), eio = (k: string) => new DOMException(`Internal error: the ${k} failed`, 'UnknownError');

/** navigator.locks of one browser: what a dead tab had is free at once. */
export class LockTable {
  names = new Map<string, { tab: Tab; mode: string; since: number; lose: (e: Error) => void }[]>(); queue: { tab: Tab; name: string; mode: string; go: () => void }[] = [];
  private fits(name: string, mode: string) { const h = this.names.get(name) ?? []; return !h.length || (mode === 'shared' && h.every((x) => x.mode === 'shared')); }
  private pump() { const shut = new Set<string>(); for (const q of [...this.queue]) { if (shut.has(q.name) || !this.fits(q.name, q.mode)) { shut.add(q.name); continue; } this.queue.splice(this.queue.indexOf(q), 1); q.go(); if (q.mode === 'exclusive') shut.add(q.name); } }
  gone(tab: Tab) { for (const [n, h] of this.names) { const left = h.filter((x) => x.tab !== tab); if (left.length) this.names.set(n, left); else this.names.delete(n); } this.queue = this.queue.filter((q) => q.tab !== tab); this.pump(); }
  for(tab: Tab): LockManagerLike {
    const locks: LockManagerLike = {
      request: async (name: string, o: any, cb: any): Promise<any> => {
        if (here.getStore()?.tab !== tab) return here.run({ tab }, () => (locks as any).request(name, o, cb)); // (the story read an answer, and the page goes on from there: it is that page's work)
        if (tab.dead) return never(); const mode = o.mode ?? 'exclusive'; let lose!: (e: Error) => void; const lost = new Promise<never>((_, no) => { lose = no; }); lost.catch(() => {}); const me = { tab, mode, since: 0, lose };
        const take = () => { me.since = now(); this.names.set(name, [...this.names.get(name) ?? [], me]); };
        if (o.steal) { for (const x of this.names.get(name) ?? []) x.lose(Object.assign(new Error('The lock was stolen by another request.'), { name: 'AbortError' })); this.names.delete(name); take(); }
        else if (o.ifAvailable) { if (this.queue.some((q) => q.name === name) || !this.fits(name, mode)) { const press = here.getStore()?.press; if (press && /^call-guard:/.test(name) && (this.names.get(name) ?? []).some((x) => x.tab !== tab && now() - x.since < 30_000)) press.met = true; return cb(null); } take(); }
        else await new Promise<void>((r) => { this.queue.push({ tab, name, mode, go: () => { take(); r(); } }); this.pump(); });
        if (tab.dead) return never();
        try { return await Promise.race([cb({ name, mode }), lost]); } finally { if (!tab.dead) { const h = (this.names.get(name) ?? []).filter((x) => x !== me); if (h.length) this.names.set(name, h); else this.names.delete(name); this.pump(); } }
      },
      query: async () => ({ held: [...this.names].flatMap(([name, h]) => h.map(({ mode }) => ({ name, mode }))) }),
    } as LockManagerLike; return locks;
  }
}

/** The store of the browser as one tab sees it: the rows are the device's. */
class TabLevel extends MemoryLevel<string, string> {
  tab: Tab; constructor(tab: Tab) { super(); this.tab = tab; const io = (k: string, kind: 'read' | 'write') => { (this as any)[k] = (...a: any[]) => tab.do_('store', kind, () => { if (kind === 'write') tab.box.snap(); return (tab.box.rows as any)[k](...a); }); }; for (const k of ['_get', '_getMany', '_has', '_hasMany']) io(k, 'read'); for (const k of ['_put', '_del', '_batch', '_clear']) io(k, 'write'); for (const k of ['_iterator', '_keys', '_values', '_getSync']) (this as any)[k] = (...a: any[]) => (tab.box.rows as any)[k](...a); }
}
/** A journal of the device as one tab uses it. */
const journalOf = (tab: Tab, raw: JournalStore): JournalStore => ({
  create: (e: any) => { tab.world.wrote(tab, e); return tab.do_('journal', 'write', () => raw.create(e), `create ${e.phase}`); }, put: (e: any) => { tab.world.wrote(tab, e); return tab.do_('journal', 'write', () => raw.put(e), `put ${e.landed ? 'landed' : e.refused ? 'refused' : e.phase}`); }, remove: (k: string, id?: string) => tab.do_('journal', 'write', () => raw.remove(k, id), 'remove'),
  get: (k: string) => tab.do_('journal', 'read', () => raw.get(k)), list: () => tab.do_('journal', 'read', () => raw.list()), tag: (t: string) => tab.do_('journal', 'look', () => raw.tag!(t)),
  ...(raw.onRemoved ? { onRemoved: (fn: () => void) => raw.onRemoved!(() => { if (!tab.dead) here.run({ tab }, fn); }) } : {}), ...(raw.reopenable ? { reopenable: (...a: any[]) => tab.do_('journal', 'look', () => (raw.reopenable as any)(...a)) } : {}),
}) as JournalStore;

/** Where one person's backups are, for all of that person's devices. */
export class Shelf {
  data = new Map<string, { text: string; version: string }>(); n = 0; /** Everything that was ever there, oldest first. */ past: string[] = [];
  for(tab: Tab) {
    const go = async <T>(kind: 'read' | 'write', fn: () => T): Promise<T> => {
      const w = tab.world, s = w.take('shelf-slow', tab); if (s) await wait(s.x!); if (w.take('shelf-silent', tab)) await never(); if (w.take('shelf-error', tab)) throw new Error('503');
      return tab.do_('shelf', kind, () => { const r = fn(); if (kind === 'write' && w.take('shelf-lost', tab)) throw new Error('connection reset'); return r; });
    };
    return {
      get: (id: string) => go('read', () => { const x = this.data.get(id); if (x) tab.box.read.push(x.text); return x ? { ...x } : null; }),
      put: (id: string, text: string, o?: { ifVersion?: string | null }) => go('write', () => { const x = this.data.get(id); if (o?.ifVersion !== undefined && (x?.version ?? null) !== o.ifVersion) return { ok: false as const, conflict: true as const }; const version = `v${++this.n}`; this.data.set(id, { text, version }); if (!/"try":/.test(text)) this.past.push(text); return { ok: true as const, version }; }),
      delete: (id: string, o?: { ifVersion?: string }) => go('write', () => { const x = this.data.get(id); if (x && o?.ifVersion !== undefined && x.version !== o.ifVersion) return { ok: false as const, conflict: true as const }; this.data.delete(id); }),
    };
  }
}

/** startCallGuardNode() over real folders instead (node.ts, loaded where a story is told that says so). */
export interface NodeSide { /** coinCheck of one process. */ coins(t: Tab): any; files(): Map<string, string>; box(b: Box): void; dead(t: Tab): void; cut(b: Box, back: number): Promise<void>; /** I781: the files of its backup folder as they would be if the power went now. */ kept(b: Box): string[]; held(b: Box): string[]; leftover(b: Box, x: number): void; text(b: Box): string; over(w: World): void; open(t: Tab, opts: any, env: any): Promise<StartSession> }
export const side: { node?: NodeSide } = {};

// ---------------------------------------------------------------- people, devices, tabs
export type Place = 'store' | 'folder' | 'file';
export class Person {
  n: number; account: string; other: string; place: Place; shelf = new Shelf(); files: { text: string; at: number; votes: number; code: string }[] = []; /** The recovery codes on this person's paper, the newest first. */ codes: string[] = []; keyed = new Set<string>(); boxes: Box[] = []; world: World; strict: boolean | undefined; /** Node: no recoveryCode is given, the app shows the code itself. */ byScreen?: boolean;
  constructor(world: World, n: number, place: Place, strict?: boolean, byScreen?: boolean) { this.byScreen = byScreen; this.world = world; this.n = n; this.place = place; this.strict = strict; this.account = `c${n}`.repeat(32); this.other = `d${n}`.repeat(32); }
}
export class Box {
  /** The backups this device was given to read, as they were, oldest first. */ read: string[] = [];
  n: number; who: Person; locks = new LockTable(); rows = new MemoryLevel<string, string>(); tabs: Tab[] = []; /** ms this device's clock is off. */ clock = 0; journals: Record<'calls' | 'deploys' | 'pays', () => JournalStore>; copies: () => CopyStore; key: KeptKey | null = null; paper = new Paper(); idb: any; copied = new Map<string, string>(); old?: OldData; version = 0; memory: MemoryJournalStore[] = [];
  /** What the store held after each of its last writes: a power cut takes some of them back. */ snaps: any[] = []; /** The recovery code this device goes on with. */ code?: string; /** It was brought here with a file, and no folder was picked: its backups are saved by hand. */ byHand?: boolean; /** I742: what is asked now, that may pick a folder for it. */ picking?: Promise<unknown>; /** A tab of it has died. */ died = false; /** When what it waits for was to be decided at the latest, as it was told. */ promise?: number;
  constructor(who: Person, n: number, idb?: any) {
    this.who = who; this.n = n; who.boxes.push(this); this.idb = idb; const mem = () => { const m = new MemoryJournalStore(); this.memory.push(m); return () => m as JournalStore; };
    this.journals = idb ? { calls: () => new IndexedDbJournalStore('calls', PW, idb), deploys: () => new IndexedDbJournalStore('deploys', PW, idb), pays: () => new IndexedDbJournalStore('pays', PW, idb) } : { calls: mem(), deploys: mem(), pays: mem() };
    this.copies = idb ? () => idbCopies('copies', PW, idb) : () => memoryCopies(this.copied); void this.rows.open(); { const f = this.paper.files = who.world.files(), get = f.get.bind(f); f.get = (k) => { const x = get(k); if (x) this.read.push(x); return x; }; } who.world.node?.box(this);
  }
  snap() { if (this.rows.status !== 'open') return; this.snaps.push(this.rows.snapshot()); if (this.snaps.length > 12) void this.snaps.shift().close(); }
  /** The power is cut: every tab dies, and the last writes of the store are gone. The journal and the second place asked for their writes to be on the disk. */
  async cut(back: number) { for (const t of [...this.tabs]) t.kill(); if (this.who.world.node) return this.who.world.node.cut(this, back); const s = this.snaps.at(-Math.min(back, this.snaps.length)); if (!s) return; if (this.rows.status !== 'open') await this.rows.open(); const all: any[] = []; for await (const [k, v] of this.rows.iterator({ snapshot: s, keyEncoding: 'buffer', valueEncoding: 'buffer' } as any)) all.push({ type: 'put', key: k, value: v }); await this.rows.clear(); await this.rows.batch(all, { keyEncoding: 'buffer', valueEncoding: 'buffer' } as any); this.snaps = []; }
  /** The locks that somebody who lives has, or waits for. */
  held(): string[] { return this.who.world.node ? this.who.world.node.held(this) : [...[...this.locks.names].filter(([, h]) => h.some((y) => y.mode === 'exclusive')).map(([n]) => n), ...this.locks.queue.map((q) => q.name)]; }
  get alive() { return this.tabs.filter((t) => !t.dead && t.s); }
}
export const PW = 'Stress-Test-Pass!x9Q', MARK = 'the-private-word-of-this-person';
export const CONTRACTS = ['a1'.repeat(32), 'b2'.repeat(32)], PLAIN = 'cc'.repeat(32), PSID = 'me', KEY0 = (n: number) => ({ tag: 'schnorr', value: `${n}e`.repeat(32) }), nameOf = (k: any) => { if (!k?.value) throw new Error('not a signing key'); return `pub ${k.value.slice(0, 40)}`; };
export class Tab {
  box: Box; world: World; n: number; dead = false; /** So many more awaits, or at the next one of this name. */ killIn = Infinity; killAt?: { what: string; nth: number; /** It is the power that goes at that call: so many writes with it. */ power?: number }; /** Another process of this device had died before it. */ next = false; frozen = 0; steps = 0; s?: StartSession; joined = new Map<string, Joined>(); rows: (Recovery & { heard: number })[] = []; open: Recovery[] = []; notices: string[] = []; version: number; opening?: Promise<boolean>; death!: () => void; died = new Promise<void>((r) => { this.death = r; }); needs = 0; level: any; asked = 0; lost = false;
  constructor(box: Box, n: number) { this.box = box; this.world = box.who.world; this.n = n; this.version = box.version; this.next = box.died; box.tabs.push(this); this.world.tabs.push(this); }
  kill(why = 'closed') { if (this.dead) return; this.dead = true; this.box.died = true; void why; this.box.locks.gone(this); this.world.node?.dead(this); this.box.tabs = this.box.tabs.filter((t) => t !== this); try { void this.s?.stop(); } catch { /* it is dead */ } this.death(); }
  /** One await that reaches the outside. look: it reads nothing that can fail. */
  async do_<T>(place: string, kind: 'read' | 'write' | 'look', fn: () => T | Promise<T>, what = place): Promise<T> {
    if (here.getStore()?.tab !== this) return here.run({ tab: this }, () => this.do_(place, kind, fn, what));
    await this.step(`${what}`); const w = this.world;
    const slow = kind !== 'look' && place !== 'shelf' ? w.take('io-slow', this, place) : undefined; if (slow) { await wait(slow.x!); if (this.dead) await never(); }
    if (kind === 'read' && w.take('io-read', this, place)) throw eio('read');
    if (kind === 'write' && place !== 'shelf') { if (w.take('disk-full', this)) throw quota(); if (w.take('io-write', this, place)) throw eio('write'); if (w.take('io-after', this, place)) { await fn(); throw eio('write'); } }
    const r = await fn(); if (this.dead) return never(); return r;
  }
  /** The tab may die before this, or stand still. */
  async step(what: string) {
    if (this.dead) await never(); this.steps++; if (--this.killIn <= 0 || (this.killAt && what.includes(this.killAt.what) && --this.killAt.nth <= 0)) { this.world.hit('kill', this); this.kill(); await never(); }
    while (this.frozen > now()) { this.world.hit('freeze', this); await wait(this.frozen - now()); if (this.dead) await never(); }
  }
}

/** A browser with the store of midnight-js under the name it gives it: of the app before call-guard/start (theirs: of another app at the same address, with the same private state id). The new version of the app is opened there (I388-I390). */
export class OldData {
  idb = newIdb(); secret: string; address: string; theirs: boolean; levels = new Map<string, MemoryLevel<string, string>>(); static DB = 'midnight-level-db';
  constructor(secret: string, address: string, theirs: boolean) { this.secret = secret; this.address = address; this.theirs = theirs; }
  private async open(): Promise<any> { return new Promise((ok, no) => { const r = this.idb.open(`level-js-${OldData.DB}`, 1), text = new TextEncoder(); r.onupgradeneeded = () => { r.result.createObjectStore(OldData.DB).put(text.encode(this.secret), text.encode(`!private-states:ab!${this.theirs ? 'e7'.repeat(32) : this.address}:${PSID}`)); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
  /** Its own data: join() and joinAsNew() are refused with the sentence. Another app's: nobody is told of it. In both nothing is changed or handed over. Something else may have stopped it before that (a locked wallet, no network). */
  async opened(w: World, tab: Tab): Promise<void> {
    const look = async () => { const db = await this.open(), all = db.transaction(OldData.DB).objectStore(OldData.DB); const rows = await new Promise((ok) => { const r = all.getAll(); r.onsuccess = () => ok(JSON.stringify(r.result.map((x: Uint8Array) => [...x]))); }); db.close(); return rows; }, was = await look();
    const providers = w.providers(tab), name = this.theirs ? 'oldapp-theirs' : 'oldapp'; providers.midnightProvider = { submitTx: async () => { w.wrong('beside the data of the app before something was sent'); throw new Error('no'); } };
    const level = (n: string) => { let l = this.levels.get(n); if (!l) this.levels.set(n, l = new MemoryLevel<string, string>()); return l; }, spec = { contractAddress: this.address, privateStateId: PSID, compiledContract: { name: 'Stress' } };
    await here.run({ tab, idb: this.idb }, async () => {
      const locks = tab.box.locks.for(tab), s = await startCallGuard({ providers, name: 'before', indexerUri: URI, lang: 'en', onBackupNeeded: () => {} }, { locks, liveness: pageLiveness(locks), levelFactory: level, sdk: w.sdk(tab) as any }).catch((e: any) => { if (!tab.dead && !e?.advice) w.wrong(`the start threw: ${e}`); return null; }); if (!s) return;
      try {
        for (const [what, go] of [['join', () => s.join(spec)], ...(this.theirs ? [] : [['joinAsNew', () => s.joinAsNew(spec, { log: [] })]])] as [string, () => Promise<any>][]) {
          const j = await go(); if (tab.dead) return; if (j.ok) { w.wrong(`${what}: the contract was joined beside the data of the app before, and nobody had decided that`); return; }
          const { code, text } = j.advice, unread = text === SAY.oldStoreUnread.en; w.say(`${name}: ${what} says ${code}`);
          if (this.theirs ? code === 'unreadable' && !unread : code === 'state-missing' || (code === 'unreadable' && !unread && text !== SAY.oldStore.en)) w.wrong(`${name}: ${what} says ${code}: ${text}`); else if (code === (this.theirs ? 'state-missing' : 'unreadable')) w.hit(name);
        }
        if ((await s.vault.list().catch(() => ({ entries: [] }))).entries.length) w.wrong('something was stored beside the data of the app before');
      } finally { s.stop(); }
    });
    if (await look() !== was) w.wrong('the data of the app before was changed');
  }
}
/** The browser's databases, where OldData is opened. */
Object.defineProperty(globalThis, 'indexedDB', { configurable: true, get: () => here.getStore()?.idb });
/** What once() goes by: the same on every device of everybody (their contracts are not the same). */ export const SECRET = new Uint8Array(32).fill(7);
export const URI = 'http://indexer.test/api/v4/graphql';
/** Who pays for a transaction of midnight-js, where nothing says that it only pays (I460). pays: it does, and nothing else. moves: and gives it a TTL that is MOVED later. sends: it hands it to a node as well, inside balanceTx: what goes wrong there (submit-*, relay-*, node-*) is what the page hears of it. */
export type Payer = 'pays' | 'moves' | 'sends'; export const PAYERS = ['pays', 'moves', 'sends'] as const, MOVED = 150_000;
export interface Said { at: number; tab: Tab; code: string; text: string; what: string }

/** Story.typed: the text without what tells its Unicode forms apart. */ export const bare = (x: unknown) => String(x).normalize('NFC').replace(/é$/, '');

export class World {
  /** Story.coins (Node): every guard has coinCheck, one list for each device, and the wallet of a device pays with its first coin that is free. */ coins = false; /** Story.same. */ same = false;
  coinCheck(tab: Tab): any { return this.coins && this.node ? this.node.coins(tab) : false; }
  /** The wallet picks a coin: not one that it holds for another transaction, nor one that is spent. One whose transaction it refused it has back at once (as Lace does), also when a node has that transaction all the same. */
  private pick(tab: Tab, id: string) { const x = this.chain.txs.get(id)!; if (!this.coins || x.coin !== undefined) return; this.chain.go(); const all = [...this.chain.txs.values()]; for (let i = 0; ; i++) { const c = `coin ${tab.box.n}.${i}`; if (all.some((y) => y.coin === c && ((y.booked && y.ttl >= now()) || (y.height !== undefined && y.status !== 'FAILURE')))) continue; x.coin = c; x.booked = true; return; } }
  start = now(); chain = new Chain(now); faults: Fault[] = []; people: Person[] = []; tabs: Tab[] = []; presses: Press[] = []; /** What is wrong with the product, in the order it was seen. */ bad: string[] = []; hits = new Map<string, number>(); /** Everything that happened, for a person who reads a red story. */ log: string[] = []; said: Said[] = []; shape = '1x1'; healed = false; order = 0; /** The next state says only what was done, so two devices that do the same come to the same state. */ alike = false; asks = 0; payments = new Map<string, Tx>(); /** See Story.payer. */ payer?: Payer; trace = !!process.env.TRACE; node?: NodeSide; files() { return this.node?.files() ?? new Map<string, string>(); } /** Every fault that really happened. */ seen = new Set<string>();
  say(s: string) { const x = `${((now() - this.start) / 1000).toFixed(1)}s ${s}`; this.log.push(x); if (this.trace) console.log('   ', x); }
  wrong(s: string) { this.say(`WRONG ${s}`); this.bad.push(s); }
  hit(f: string, tab?: Tab) { this.seen.add(f); const p = here.getStore()?.press, k = `${p?.feature ?? '-'}|${f}`; this.hits.set(k, (this.hits.get(k) ?? 0) + 1); void tab; }
  take(f: string, tab?: Tab, place?: string, call?: string): Fault | undefined {
    if (this.healed || !this.faults.length) return undefined; const t = now(), x = this.faults.find((y) => y.f === f && y.left > 0 && y.from <= t && y.until > t && (y.d < 0 || !tab || y.d === tab.box.n) && (y.b < 0 || !tab || y.b === tab.n) && (y.p === undefined || place === undefined || y.p === place) && (y.at === undefined || !!call?.includes(y.at)) && (!y.next || !!tab?.next));
    if (x && x.skip) { x.skip--; return undefined; } if (x) { x.left--; this.hit(place ? `${f}:${place}` : f, tab); } return x;
  }
  on(f: string, tab?: Tab) { const t = now(); return !this.healed && this.faults.some((y) => y.f === f && y.left > 0 && y.from <= t && y.until > t && (y.d < 0 || !tab || y.d === tab.box.n) && (this.hit(f, tab), true)); }
  /** The wallet has this account now. */
  account(tab: Tab) { return this.take('account', tab) ? tab.box.who.other : tab.box.who.account; }

  /**
   * I840: which press each journal entry is of. Noted as the product writes it: its id, while the press that made it is at work, or (one that came with a backup) the transaction it holds. A row names its entry by the
   * place, the time, the contract and the circuit, on its own device. Nothing here goes by what was pressed at about that time. Two only where a program called one circuit twice in one millisecond, one after the other in one place.
   */
  private entries = { of: new Map<string, number>(), named: new Map<string, Set<string>>() };
  private rowName(tab: Tab, x: { key?: string; at?: string; contractAddress?: string; circuitId?: string }) { return JSON.stringify([tab.box.n, x.key, x.at, x.contractAddress?.toLowerCase(), x.circuitId]); }
  wrote(tab: Tab, e: any) {
    const { of, named } = this.entries, p = (e.txIds ?? []).map((t: string) => this.chain.txs.get(t)?.press).find((n: unknown) => n !== undefined) ?? here.getStore()?.press?.n; if (!of.has(e.id) && p !== undefined) of.set(e.id, p);
    const name = this.rowName(tab, { ...e, at: e.pressedAt ?? e.createdAt }); named.set(name, (named.get(name) ?? new Set()).add(e.id));
  }
  pressOf(tab: Tab, r: { key?: string; pressedAt?: string; contractAddress?: string; circuitId?: string }): Press[] { const l = [...this.entries.named.get(this.rowName(tab, { ...r, at: r.pressedAt })) ?? []].map((id) => this.entries.of.get(id)).filter((n) => n !== undefined && n >= 0); return [...new Set(l)].map((n) => this.presses[n!]); }

  /** The indexer, the node's RPC: whatever is fetched. */
  async fetch(_u: string, init: any): Promise<any> {
    const tab = here.getStore()?.tab; if (tab?.dead) return never(); await wait(30); if (tab) await tab.step('fetch');
    if (this.take('idx-down', tab)) throw new TypeError('fetch failed'); if (this.take('idx-500', tab)) return { ok: false, status: 503, json: async () => ({}) };
    if (this.take('idx-never', tab)) return new Promise((_, no) => { init.signal?.addEventListener('abort', () => no(init.signal.reason)); });
    const lag = this.take('idx-lag', tab), shrink = this.take('idx-shrink', tab), flap = this.take('idx-flap', tab), n = ++this.asks, body = graphql(this.chain, init.body, { lag: () => 1 + (lag?.x ?? 0) + (shrink?.x ?? 0) + (flap && n % 2 ? flap.x! : 0), behind: () => (/\$i0/.test(String(init.body)) ? this.take('idx-behind', tab)?.x ?? 0 : 0), junk: () => !!this.take('idx-junk', tab) }); // (finalized blocks only: one behind)
    if (tab?.dead) return never(); return { ok: true, status: 200, json: async () => body };
  }
  tx(tab: Tab, x: Partial<Tx> & Pick<Tx, 'kind' | 'labels' | 'at'>, ms = 600_000): Tx {
    const p = here.getStore()?.press, t: Tx = { id: hex32(), ttl: now() + tab.box.clock + ms /* (midnight-js goes by the clock of the device) */, who: `${tab.box.who.n}`, wish: p?.wish ?? '?', press: p?.n ?? -1, handed: [], relayed: [], ...x }; (t as any).made = now(); this.chain.txs.set(t.id, t); p?.txs.push(t); return t;
  }
  /** The bytes are given to the wallet. relays: what it does with them, and what it answers. */
  async hand(tab: Tab, id: string): Promise<string> { try { return await this.handed(tab, id); } catch (e) { const x = this.chain.txs.get(id)!; x.booked = false; (x as any).turned = true; throw e; } }
  private async handed(tab: Tab, id: string): Promise<string> {
    await tab.step('hand over'); const x = this.chain.txs.get(id)!; x.handed.push(now()); ((x as any).boxes ??= []).push(tab.box.n); here.getStore()?.press?.handed.push(now()); this.say(`${T(tab)} hands over ${x.labels.join('+')} ${id.slice(0, 6)}${x.handed.length > 1 ? ' once more' : ''}`);
    // I424: what another device made goes from here only when its person presses it here
    const by = this.presses[x.press]; if (by && by.tab.box !== tab.box && !this.presses.some((p) => p.tab.box === tab.box && p.wish === by.wish)) this.wrong(`${x.labels.join('+')} was made on d${by.tab.box.n}, and goes from d${tab.box.n}, where nobody pressed it`);
    this.envelope(tab, x); this.beside(tab, x); this.anew(tab, x);
    if (this.take('submit-reject', tab)) throw api('Rejected', 'User rejected'); if (this.take('submit-lost', tab)) throw api('Disconnected', 'the connection was lost');
    for (const k in NODE) if (k !== 'node-1013' && this.take(k, tab)) { (x as any).no ??= now(); throw NODE[k](); } this.chain.go(); if (x.ttl < now()) throw NODE['node-1010']();
    if (this.chain.taken(x)) { this.hit('node-coin', tab); (x as any).no ??= now(); throw NODE['node-1010'](); }
    const slow = this.take('pool-slow', tab); if (this.take('pool-drop', tab)) { if (x.ready === undefined) x.dropped = true; } else x.dropped = false; if (this.take('land-fail', tab)) x.fate ??= 'FAILURE'; if (this.take('land-part', tab)) x.fate ??= 'PARTIAL_SUCCESS';
    this.chain.relay(x, 400 + (slow?.x ?? 0)); await tab.step('answered');
    if (this.take('relay-reject', tab)) throw api('Rejected', 'User rejected'); if (this.take('relay-lost', tab)) throw api('Disconnected', 'the connection was lost'); if (this.take('node-1013', tab)) throw NODE['node-1013'](); if (this.take('relay-error', tab)) throw new Error('Transaction submission failed'); if (this.take('relay-1011', tab)) throw Object.assign(new Error('Internal Error'), { code: 1011 }) /* I732: what the socket closed with, passed on as it is */;
    if (this.take('relay-never', tab)) await never(); const late = this.take('relay-late', tab); await wait(300 + (late?.x ?? 0)); if (tab.dead) return never(); return id;
  }
  /** I35, I460: what goes for the first time was not made without one of this device that is on the chain by now for all to see. Asked where nothing but the wallet, the node and the pool went wrong, and not of a server that sends by itself. */
  private beside(tab: Tab, x: Tx) {
    if (this.payer === 'sends' || x.kind === 'pay' || x.at === PLAIN || x.handed.length > 1 || ![...this.seen].every((f) => /^(relay|submit|window|pool|payer|node|do-open|once$|key$|deploy$)/.test(f))) return; const mine = (t: Tx) => t.who === x.who && (t as any).boxes?.[0] === tab.box.n, at = (t: Tx) => (t as any).made ?? 0;
    for (const t of this.chain.landed((y) => y !== x && mine(y) && y.kind === x.kind && (x.kind === 'deploy' ? y.labels[0] === x.labels[0] && y.address !== x.address : y.at === x.at) && y.time! > at(x) && y.time! < now() - 12_000)) this.wrong(`${x.labels.join('+')} goes ${((now() - t.time!) / 1000).toFixed(0)} s after ${t.labels.join('+')} landed, and was made without it`);
  }
  /** I535: a request that the wallet said it refused, pressed again, is no new transaction while the first one can land. Asked of requests that can be compared, on one device, where nothing else has landed on that contract since, and where nothing but the wallet, the node and the pool went wrong. */
  private anew(tab: Tab, x: Tx) {
    const p = this.presses[x.press]; if (this.payer || !p || !['call', 'batch', 'plain'].includes(p.feature) || x.handed.length > 1 || ![...this.seen].every((f) => /^(relay|submit|window|pool|node|do-open)/.test(f))) return;
    const y = [...this.chain.txs.values()].find((t) => t !== x && t.wish === x.wish && t.kind === 'call' && t.who === x.who && (t as any).boxes?.[0] === tab.box.n && t.handed.length && !(t as any).no && t.height === undefined && t.ttl > now()); if (!y) return;
    if (x.at !== PLAIN && this.chain.landed((t) => t.at === x.at && t.who === x.who && t.time! > (y as any).made).length) return; this.wrong(`${x.labels.join('+')} was refused, and goes as another transaction while the first one can still land`);
  }
  /** Told by chaos.ts: at a hand-over, what the backup holds is looked at. */ envelope: (tab: Tab, x: Tx) => void = () => {};

  private async window(tab: Tab) {
    await tab.step('wallet asked'); if (this.take('window-never', tab)) await never(); const l = this.take('window-late', tab); await wait(500 + (l?.x ?? 0)); if (tab.dead) return never(); if (this.take('window-reject', tab)) throw api('Rejected', 'User rejected'); if (this.take('window-lost', tab)) throw api('Disconnected', 'the connection was lost');
    if (this.take('window-error', tab)) throw new Error('Something went wrong in the wallet'); if (this.take('dust', tab)) throw Object.assign(new Error('Insufficient Funds'), { name: 'InsufficientFundsError' });
  }
  private async paid(tab: Tab, tx: any) {
    this.hit(`payer-${this.payer}`, tab); if (this.payer === 'sends') { const more = this.take('payer-longer', tab); if (more) this.chain.txs.get(tx.id)!.ttl += more.x!; /* (I531: it gives it more time, and nobody hears of that) */ await this.hand(tab, tx.id); if (more) await never(); } if (this.payer !== 'moves') return tx;
    const x = this.chain.txs.get(tx.id)!; x.ttl += MOVED; return { ...tx, ttl: tx.ttl + MOVED };
  }
  /** midnight-js works out the transaction: it reads the contract from the chain for that. */
  async build(tab: Tab) { await tab.step('build'); if (this.take('build-never', tab)) await never(); const l = this.take('build-late', tab); if (l) await wait(l.x!); if (tab.dead) return never(); if (this.take('build-error', tab)) throw new TypeError('fetch failed'); }
  private async prove(tab: Tab) { await tab.step('prove'); if (this.take('prove-never', tab)) await never(); const l = this.take('prove-late', tab); await wait(1_500 + (l?.x ?? 0)); if (tab.dead) return never(); if (this.take('prove-error', tab)) throw new TypeError('fetch failed'); }
  providers(tab: Tab) {
    const w = this, me = tab.box.who;
    return {
      config: { networkId: 'undeployed', ttlSeconds: 600 }, proofProvider: { proveTx: async (tx: any) => { await w.prove(tab); return tx; } },
      walletProvider: { getCoinPublicKey: () => me.account, getEncryptionPublicKey: () => 'e0'.repeat(32), balanceTx: w.payer ? async (tx: any) => { const p = here.getStore()?.press as any; if (p) p.row ??= now(); /* (it may go from here on, I460: the way to stop it is to say no in that window) */ await w.window(tab); w.pick(tab, tx.id); return w.paid(tab, tx); } : onlyBalances(async (tx: any) => { await w.window(tab); w.pick(tab, tx.id); return tx; }) },
      midnightProvider: { submitTx: (tx: any) => (w.payer === 'sends' && w.chain.txs.get(tx.id)!.relayed.length ? tab.do_('submit', 'look', () => tx.id) /* (the server has sent it: the app hands on its id) */ : w.hand(tab, tx.id)) },
      publicDataProvider: { queryContractState: async (address: string) => { await tab.step('query'); await wait(30); if (w.take('idx-down', tab)) throw new TypeError('fetch failed'); if (w.take('idx-never', tab)) await never(); w.chain.go(); return { contractState: { deserialize: () => ({ data: { once: new Set(w.chain.once), address } }) } }; } },
    };
  }
  wallet(tab: Tab) {
    const w = this;
    return {
      getConnectionStatus: async () => { await tab.step('status'); return w.on('window-lost', tab) ? { status: 'disconnected' } : { status: 'connected', networkId: 'undeployed' }; }, getDustBalance: async () => { await tab.step('status'); return w.on('dust', tab) ? { balance: 0n, cap: 0n } : { balance: 5n, cap: 10n }; }, getShieldedAddresses: async () => { await tab.step('account'); return { shieldedCoinPublicKey: w.account(tab) }; },
      makeTransfer: async (outputs: any[]) => { await w.window(tab); await w.prove(tab); const o = outputs[0], t = w.tx(tab, { kind: 'pay', labels: [`pay ${o.recipient}`], at: '', recipient: o.recipient, value: o.value }, 3_600_000); return { tx: Buffer.from(JSON.stringify({ id: t.id, ttl: t.ttl })).toString('hex') }; },
      submitTransaction: async (hex: string): Promise<void> => { await w.hand(tab, JSON.parse(Buffer.from(hex, 'hex').toString()).id); },
    };
  }
  /** What midnight-js does for a call. The next private state has a log of what was done, so what is stored says which requests it holds. */
  sdk(tab: Tab) {
    const w = this;
    return {
      era: 'v9', inspect: (tx: any) => { const c = w.chain.txs.get(tx.id)?.coin; return { txIds: [tx.id], ttl: tx.ttl, zswap: c ? [c] : [], dust: [] }; }, txBytes: (tx: any) => new TextEncoder().encode(JSON.stringify(tx)), fromBytes: (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)),
      async createUnprovenCallTx(p: any, o: any) {
        await w.build(tab); const P = here.getStore()?.press; if (P) P.built++; const calls: [string, unknown[]][] = o.calls ? o.calls.map((c: any) => [c.circuitId ?? c.circuit, c.args ?? []]) : /\+/.test(o.circuitId) ? (o.args ?? []) .map((c: any) => [c[0], c.slice(1)]) : [[o.circuitId, o.args ?? []]], labels = calls.map(([c, a]) => `${c}(${bare(a[0])})`), has = 'privateStateId' in o;
        const cur = has ? await p.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId) : undefined; if (has && !cur) throw Object.assign(new Error('No private state found'), { name: 'PrivateStateNotFoundError' });
        if (has && cur.shape !== tab.version) { w.wrong(`the code of version ${tab.version} was given a state of version ${cur.shape}`); throw new Error('shape'); }
        if (has && calls[0][0] === 'patched' && cur.amount !== String(calls[0][1][0])) w.wrong(`patchState: the request ${labels[0]} was made from a state without its patch (${cur.amount})`);
        const once = calls[0][0] === 'claim' ? Buffer.from(await onceId(o.contractAddress, { secret: SECRET, name: String(calls[0][1][0]) })).toString('hex') : undefined; if (once && w.chain.top && w.chain.once.has(once)) throw new Error('failed assert: some words');
        const t = w.tx(tab, { kind: 'call', labels, at: o.contractAddress, ...(once ? { once } : {}) }); w.say(`${T(tab)} makes ${labels.join('+')} ${t.id.slice(0, 6)}`);
        return { private: { ...(has ? { nextPrivateState: calls[0][0] === 'leave' ? null /* I551 */ : w.same ? cur : { ...cur, log: [...cur.log, ...labels], ...(w.alike ? {} : { last: t.id, ids: [...cur.ids ?? [], t.id] }) } } : { nextPrivateState: undefined }), result: `result of ${labels.join('+')}`, unprovenTx: { id: t.id, ttl: t.ttl } }, public: { nextContractState: 'cs' } };
      },
      async submitTxAsync(p: any, o: any) { return p.midnightProvider.submitTx(await p.walletProvider.balanceTx(await p.proofProvider.proveTx(o.unprovenTx))); },
    };
  }
  async open(tab: Tab): Promise<StartSession> {
    const w = this, { box } = tab, who = box.who, person = who; const mine = (r: any) => { if (tab.dead) return; const t = now(); tab.open = r; for (const x of r) tab.rows.push(Object.assign(Object.create(x), { heard: t })); this.heard(tab, r); };
    const folder = who.place === 'folder' && !this.node ? box.paper.file({ live() {}, step() {} } as any, box) : undefined, env: any = {
      journal: journalOf(tab, box.journals.calls()), deployJournal: journalOf(tab, box.journals.deploys()), transferJournal: journalOf(tab, box.journals.pays()), transferTools: { paidIn: async () => [1], sameAccount },
      copies: ((c) => ({ get: (k: string) => tab.do_('copies', 'read', () => c.get(k)), kept: (k: string) => tab.do_('copies', 'read', () => c.kept(k)), put: (...a: any[]) => tab.do_('copies', 'write', () => (c.put as any)(...a)) }))(box.copies()),
      liveness: pageLiveness(box.locks.for(tab)), locks: box.locks.for(tab), levelFactory: () => new TabLevel(tab) /* as the default does: each errand opens its own */, password: () => PW, sdk: this.sdk(tab),
      find: async (p: any, o: any) => {
        await tab.step('find'); if (w.take('idx-down', tab)) throw new TypeError('fetch failed'); await wait(100); const ps = p.privateStateProvider; let signingKey = await ps.getSigningKey(o.contractAddress); if (!signingKey) { signingKey = who.keyed.has(o.contractAddress) ? { tag: 'schnorr', value: hex32() } : KEY0(who.n); await ps.setSigningKey(o.contractAddress, signingKey); }
        who.keyed.add(o.contractAddress); if ('initialPrivateState' in o) await ps.forContract(o.contractAddress).set(o.privateStateId, o.initialPrivateState); const no = async () => { throw new Error('the unguarded handle was called'); }, initialPrivateState = 'privateStateId' in o ? await ps.forContract(o.contractAddress).get(o.privateStateId) : undefined;
        if (initialPrivateState === null) throw Object.assign(new Error(`No private state found at private state ID '${o.privateStateId}'`), { name: 'PrivateStateNotFoundError' });
        return { era: 'v9', compiledContract: o.compiledContract, contractAddress: o.contractAddress, callTx: Object.fromEntries(CIRCUITS.map((c) => [c, no])), deployTxData: { era: 'v9', private: { signingKey, initialPrivateState }, public: { contractAddress: o.contractAddress } } };
      },
      buildDeploy: async (_p: any, o: any) => {
        await w.build(tab); const address = hex32(), signingKey = o.signingKey ?? { tag: 'schnorr', value: hex32() }, t = w.tx(tab, { kind: 'deploy', labels: [`deploy ${o.privateStateId}`], at: address, address }); this.chain.keys.set(address, { key: nameOf(signingKey), counter: 0n }); this.deployed.set(t.id, { address, key: signingKey, state: { ...o.initialPrivateState } }); w.say(`${T(tab)} makes deploy ${o.privateStateId} ${t.id.slice(0, 6)}`);
        return { era: 'v9', public: { contractAddress: address, initialContractState: 'cs' }, private: { signingKey, initialPrivateState: { ...o.initialPrivateState }, unprovenTx: { id: t.id, ttl: t.ttl } } };
      },
      sameDeploy: async (was: any, address: string) => { const m = this.deployed.get(was.id); if (!m) return null; const t = w.tx(tab, { kind: 'deploy', labels: [...this.chain.txs.get(was.id)!.labels], at: address, address }); this.deployed.set(t.id, m); return { id: t.id, ttl: t.ttl }; },
      authority: {
        now: async (a: string) => { await tab.step('query'); if (w.take('idx-down', tab)) throw new TypeError('fetch failed'); if (w.take('idx-never', tab)) await never(); await wait(30); w.chain.go(); const c = w.chain.keys.get(a); if (!c) throw Object.assign(new Error('no contract'), { name: 'ContractNotFoundError' }); if (c.counter > 0n && w.take('key-behind', tab)) return { keys: [nameOf(KEY0(tab.box.who.n))], threshold: 1, counter: 0n }; /* I530: an indexer that is behind */ return { keys: [c.key, ...(c.others ?? [])], threshold: 1, counter: c.counter }; }, nameOf: async (k: any) => nameOf(k), draw: async () => ({ tag: 'schnorr', value: hex32() }),
        replace: async (p: any, _c: unknown, address: string, to: any, read: any) => {
          await w.build(tab); const by = await p.privateStateProvider.getSigningKey(address), c = (w.chain.go(), w.chain.keys.get(address)!); if (w.take('key-count', tab)) c.counter++; /* another update by whoever has the key */ if (w.take('key-other', tab)) { c.others = [nameOf({ value: hex32() })]; c.counter++; }
          read({ keys: [c.key, ...(c.others ?? [])], threshold: 1, counter: c.counter }); const t = w.tx(tab, { kind: 'key', labels: [`key ${address.slice(0, 2)}`], at: address, by: nameOf(by), to: nameOf(to), counter: c.counter }); w.say(`${T(tab)} makes key ${address.slice(0, 2)} ${t.id.slice(0, 6)}`);
          await w.prove(tab); await p.midnightProvider.submitTx(await p.walletProvider.balanceTx({ id: t.id, ttl: t.ttl })); while (t.height === undefined || w.chain.top - 1 < t.height) { if (tab.dead) await never(); await wait(1_000); w.chain.go(); } if (t.status !== 'SUCCESS') throw Object.assign(new Error('replace-authority failed'), { name: 'TxFailedError' }); await p.privateStateProvider.setSigningKey(address, to);
        },
      },
      keys: { get: () => tab.do_('keys', 'read', () => box.key), set: (k: KeptKey) => tab.do_('keys', 'write', () => { box.key = k; }) }, ...(folder ? { autoFile: folder } : {}),
    };
    let s: StartSession | undefined; const need = async (n: any) => { tab.needs++; if (tab.dead || !s) return; const late = n.cancel ? this.take('save-late', tab) : undefined; /* I855: a person who takes their time (only a story that asks for it) */ if (late) { await wait(late.x!); if (tab.dead) return; } if (n.cancel) { this.say(`${T(tab)} saves the file a request waits for`); box.picking = s.setUpBackup({ saveFile: async (f: File) => { if (!tab.dead) person.files.push({ text: await f.text(), at: now(), votes: 0 }); } }).then((b: any) => { if (person.place === 'folder' && b?.ok && b.how === 'window') box.byHand = false; /* I692: a folder was picked for it: from here on that is where its backups go, as after the backup button */ }).catch((e: any) => { if (!tab.dead) this.wrong(`setUpBackup threw: ${e?.message}`); }); } };
    const start = this.node ? (o: any, e: any) => this.node!.open(tab, o, e) : startCallGuard;
    s = await start({ backup: 'first', providers: this.providers(tab), name: 'stress', indexerUri: URI, lang: 'en', wallet: this.wallet(tab) as any, onChange: mine, onBackup: (a: any) => { tab.notices.push(a?.code ?? '-'); }, onBackupNeeded: (n: any) => { void need(n); }, ...(who.place === 'store' ? { backupStore: who.shelf.for(tab) as any } : {}), ...(who.strict === undefined ? {} : { strict: who.strict }) }, env);
    return s;
  }
  heard: (tab: Tab, rows: Recovery[]) => void = () => {}; deployed = new Map<string, { address: string; key: any; state: any }>();
}
export const T = (t: Tab) => `d${t.box.n}.${t.n}${t.dead ? '(dead)' : ''}`, CIRCUITS = ['reveal', 'claimItem', 'claimProceeds', 'fresh', 'patched', 'claim', 'leave'];
/** The world whose requests the fetch() of this process serves. A tab knows its own. */
globalThis.fetch = (async (u: any, i: any) => { const t = here.getStore()?.tab; if (!t) throw new TypeError('fetch failed: nobody asks'); return t.world.fetch(String(u), i); }) as any;
/** BroadcastChannel of the one browser a tab is in, on the virtual clock. */
const channels = new Map<string, Set<any>>();
(globalThis as any).BroadcastChannel = class { onmessage: any = null; of = { tab: here.getStore()?.tab }; key: string; constructor(name: string) { const t = here.getStore()?.tab; this.key = `${t?.box.n}${t?.world.node ? `.${t.world.tabs.indexOf(t)}` : ''}:${name}`; /* (processes do not hear one another so) */ let s = channels.get(this.key); if (!s) channels.set(this.key, s = new Set()); s.add(this); } postMessage(data: unknown) { for (const c of channels.get(this.key) ?? []) if (c !== this) setTimeout(() => here.run(c.of, () => c.onmessage?.({ data })), 0); /* (it runs in the tab that hears it) */ } close() { const s = channels.get(this.key); s?.delete(this); if (!s?.size) channels.delete(this.key); } };
export const newIdb = () => { const { IDBFactory } = createRequire(import.meta.url)('fake-indexeddb'); return new IDBFactory(); };
