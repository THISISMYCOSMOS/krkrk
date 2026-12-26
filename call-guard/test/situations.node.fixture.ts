// For test/situations.node.unit.ts: a computer that runs the two Node examples of the docs as they stand, over the fake chain, wallet and proof of
// test/situations.fixture.ts. docs/TOOLS.md "Node 앱에 백업 붙이기" is the vault, the guard, join(), backup() and restore(); docs/REFERENCE.md "Node" is the
// request with what the app shows for each error. FileJournalStore on a real folder; the state store is a Level store that this can let die, fail and go back.
import { Fault, PayDevice, World, wait, type Rows } from './situations.fixture.ts';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import * as portable from '../portable/index.ts';
import * as core from '../src/index.ts';
import * as vaults from '../vault/index.ts';
import { isolatedLocks } from '../vault/locks.ts';
import { ADDR, COIN, PSID, PW, fakeProviders } from './start.fixture.ts';
import { pageLiveness } from './deploy.fixture.ts';

export const at = { contractAddress: ADDR, privateStateId: PSID }, KEY1 = { tag: 'schnorr', value: 'fe'.repeat(32) }, FIRST = { votes: 0, secret: 's' }, FILEPW = 'File-Páss-wörd!7Q';
const NOW: { core: any; vault: any; portable: any } = { core, vault: vaults, portable };
const doc = (file: string, from: RegExp) => { const t = from.exec(readFileSync(new URL(`../docs/${file}`, import.meta.url), 'utf8')); assert.ok(t, `docs/${file}: the example is not there`); return ts.transpileModule(t[1].replace(/^import .*$/gm, ''), { compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext } }).outputText; };
const BACKUP = doc('TOOLS.md', /```ts\n(import \{ readFile[\s\S]*?)```/), NODE = doc('REFERENCE.md', /### Node\n\n```ts\n([\s\S]*?)```/), CATCH = /try \{[\s\S]*\n\}\s*$/.exec(NODE)![0];
const make = (args: string[], body: string) => new (Object.getPrototypeOf(async () => {}).constructor)(...args, body) as (...a: any[]) => Promise<any>;
/** What the app of the example shows. */
export const SHOWS = ['showDone', 'showBusy', 'showPending', 'showRefused', 'showNotSent', 'showCheckAgain'] as const;

export interface Machine { d: PayDevice; f: Fault; dir: string; vault: any; guard: any; journal: any; join: any; backup: any; restore: any; said: string[]; warned: any[]; level: any }
export class NodeWorld extends World {
  scratch = mkdtempSync(path.join(tmpdir(), 'cg-sit-')); n = 0; machines: Machine[] = []; /** 30 minutes (I34). */ stale: number | undefined; events: ((e: any) => void) | undefined; /** The app gives scopeNow (I28), which the examples leave to apps whose wallet changes its account. */ asks = false; /** Every rename takes this long (ms). */ slowDisk = 0;
  folder() { return path.join(this.scratch, `d${++this.n}`); }
  dirs = new WeakMap<PayDevice, string>();
  dirOf(d: PayDevice) { let x = this.dirs.get(d); if (!x) this.dirs.set(d, x = this.folder()); return x; }
  /** The journal of the docs, on a real folder, that dies with its process. */
  journalOf(d: PayDevice, password = PW, code: any = core) {
    const inner: any = new code.FileJournalStore(path.join(this.dirOf(d), 'journal'), password, ...(this.stale ? [{ holdStaleMs: this.stale }] : [])), { life } = d, writes = new Set(['create', 'put', 'remove']);
    return new Proxy(inner, { get: (t, k) => { const v = t[k]; return typeof v !== 'function' ? v : (...a: any[]) => { try { if (writes.has(String(k))) life.step(`journal ${String(k)}${a[0]?.phase ? ` ${a[0].phase}` : ''}`); else life.live(); } catch (e) { return Promise.reject(e); } return v.apply(t, a); }; } });
  }
  providersOf(d: PayDevice, f: Fault) {
    const hooks = this.hooksOf(d, f), p: any = fakeProviders(this.io, hooks), submit = p.midnightProvider.submitTx, { life } = d;
    p.midnightProvider.submitTx = async (tx: any) => { life.handing = tx.id; life.step('hand over'); const id = await submit(tx); life.step('answered'); return id; }; p.walletProvider.getCoinPublicKey = () => f.account; return { p, hooks };
  }
  nodeOpts(d: PayDevice, f: Fault, hooks: any, scope?: string) { const mine = f.account, e: any = this.env(d, f, hooks); return { chain: e.chain, sdk: e.sdk, liveness: this.process(d), waitMs: this.waitMs, stallMs: this.stallMs, pollMs: 2, refusedSettleMs: this.settleMs, ttlMarginMs: 1_000, ...(this.asks ? { scopeNow: () => (f.account === mine ? scope! : f.account) } : {}) }; }
  /** Every guard is a process of its own: what is shared is the journal's folder (its holds) and the store. Its owner lives as long as its machine. */
  runs = new Map<string, PayDevice>();
  process(d: PayDevice) { const own = pageLiveness(isolatedLocks() as any), run = own.me().run; this.runs.set(run, d); return { ...own, me: () => ({ ...own.me(), pid: process.pid }), alive: (o: any) => { const at = this.runs.get(o.run); return !!at && !at.life.dead; } }; }
  anchor = { read: async () => { const w = this.io.read(); if (w.offline) throw new TypeError('fetch failed'); return { height: Object.keys(w.landed).length + 1, blockHash: 'b1'.repeat(32), chainTime: new Date(w.chainTime).toISOString(), genesis: w.genesis ?? 'ab'.repeat(32) }; } };
  /** A process: the app of docs/TOOLS.md. */
  async machine(d: PayDevice = this.d, o: { f?: Fault; password?: string; code?: { core: any; vault: any; portable: any }; events?: (e: any) => void } = {}): Promise<Machine> {
    const { core, portable } = o.code ?? NOW, { createVault } = (o.code ?? NOW).vault, locks = isolatedLocks(), f = o.f ?? new Fault(), { p, hooks } = this.providersOf(d, f), dir = this.dirOf(d), said: string[] = [], warned: any[] = [], w = this, { life } = d, file = (x: string) => (x.startsWith('./') ? path.join(dir, path.basename(x)) : x), level: any = d.level, get = Object.getPrototypeOf(level)._get;
    await import('node:fs/promises').then((x) => x.mkdir(dir, { recursive: true })); level._get = async (...a: unknown[]) => { if (this.readFails > 0) { this.readFails--; this.hit('read failed'); throw new Error('the disk cannot be read'); } return get.apply(level, a); };
    const deps: any = {
      readFile: (x: string, e: any) => { life.live(); return readFile(file(x), e); }, writeFile: (x: string, y: string) => { life.step(`file ${path.basename(x)}`); return writeFile(file(x), y); }, rename: async (x: string, y: string) => { life.step(`rename ${path.basename(y)}`); if (this.slowDisk) await new Promise((r) => { setTimeout(r, this.slowDisk); }); return rename(file(x), file(y)); }, rm: (x: string, y: any) => { life.step(`rm ${path.basename(x)}`); return rm(file(x), y); },
      Level: class { constructor() { return level; } }, createVault: (y: any) => createVault({ ...y, indexerUri: undefined, chain: w.nodeOpts(d, f, hooks).chain, onEvent: (e: any) => { warned.push(e); } }), memoryLocks: () => locks, FileJournalStore: class { constructor(_: string, pw: string) { return w.journalOf(d, pw, core); } },
      createCallGuard: (y: any, z: any) => core.createCallGuard(y, { ...z, indexerUri: undefined, ...w.nodeOpts(d, f, hooks, z.scope), ...(o.events ? { onEvent: o.events } : {}) }), BackupIncompleteError: portable.BackupIncompleteError, fromVault: portable.fromVault,
      exportBackup: (y: any) => portable.exportBackup({ ...y, indexerUri: undefined, anchor: w.anchor }), importBackup: (y: string, z: any, c: any) => portable.importBackup(y, { ...z, indexerUri: undefined, anchor: w.anchor }, c),
      findDeployedContract: async (y: any, z: any) => { if (f.answer) await f.answer; /* the network */ if (!await y.privateStateProvider.getSigningKey(z.contractAddress)) await y.privateStateProvider.setSigningKey(z.contractAddress, KEY1); return { ok: true }; },
      providers: p, networkId: 'undeployed', indexerUri: 'x', storeFolder: dir, storePassword: o.password ?? PW, compiledContract: {}, say: (s: string) => { said.push(s); },
    };
    const r = await make(Object.keys(deps), `${BACKUP}\nreturn { join, backup, restore, vault, guard, journal };`)(...Object.values(deps)), m: Machine = { ...r, d, f, dir, said, warned, level: d.level }; this.machines.push(m); return m;
  }
  /** The app of docs/REFERENCE.md "Node", over midnight-js's own store: a start, and one request. What it showed. */
  async reference(d: PayDevice, f: Fault, args: any[], code: any = core): Promise<{ showed: { what: string; e: any; more?: any }[]; found?: any; guard: any }> {
    const { p, hooks } = this.providersOf(d, f), showed: { what: string; e: any; more?: any }[] = []; let guard: any; p.privateStateProvider = this.store(d);
    const deps: any = { ...code, createCallGuard: (_: any, z: any) => (guard = code.createCallGuard(p, { ...z, indexerUri: undefined, ...this.nodeOpts(d, f, hooks, z.scope), ...(this.events ? { onEvent: this.events } : {}) })), FileJournalStore: class { constructor(_: string, pw: string) { return (deps.w as NodeWorld).journalOf(d, pw, code); } }, w: this, password: PW, ...at, circuitId: 'reveal', compiledContract: {}, args, log: () => {}, ...Object.fromEntries(SHOWS.map((s) => [s, (e: any, more: any) => { showed.push({ what: s, e, more }); }])) };
    const body = NODE.replace(/const providers = \{[^\n]*\n/, '').replace(/(\n\}\s*)$/, '$1\nreturn typeof FOUND === "undefined" ? undefined : FOUND;').replace('const found = await', 'var FOUND, found = FOUND = await'); deps.providers = p; const found = await make(Object.keys(deps), body)(...Object.values(deps)); return { showed, found, guard };
  }
  /** midnight-js's own private state store, as an app has it without call-guard. */
  store(d: PayDevice): any { return levelPrivateStateProvider({ levelFactory: () => d.level as any, midnightDbName: 'my-dapp', accountId: COIN, privateStoragePasswordProvider: () => PW } as any); }
  /** The same computer after its process ended (`level`: its store went back to this). */
  async restarted(m: { d: PayDevice }, o: { level?: Rows; f?: Fault } = {}) {
    const d = await m.d.died(), dir = this.folder(); cpSync(this.dirOf(m.d), dir, { recursive: true });
    for (const f of existsSync(path.join(dir, 'journal')) ? readdirSync(path.join(dir, 'journal')) : []) if (/\.(hold|lock)$/.test(f)) { const at = path.join(dir, 'journal', f), was = JSON.parse(readFileSync(at, 'utf8')); writeFileSync(at, JSON.stringify({ ...was, run: 'of the process that ended' })); } // (it is this test's own process that would look alive)
    this.dirs.set(d, dir); if (this.d === m.d) this.d = d; // (a folder of its own: nothing of the dead process can reach it)
    if (o.level) { if (d.level.status !== 'open') await d.level.open(); await d.level.clear(); await d.level.batch(o.level as any); d.life.steps = []; } return d;
  }
  /** One request, through the try and catch of docs/REFERENCE.md. */
  async call(m: Machine, circuit: 'call' | 'plain' | 'batch', args: any[]): Promise<{ showed: { what: string; e: any; more?: any }[]; found?: any }> {
    const showed: { what: string; e: any; more?: any }[] = [], own = circuit === 'plain' ? { contractAddress: 'cc'.repeat(32) } : at, run = (o: any) => (circuit === 'batch' ? m.guard.batch({ ...at, compiledContract: {}, calls: args.map((n: any) => ({ circuitId: 'reveal', args: [n] })) }) : m.guard.callTx({ ...o, ...own }));
    const deps: any = { ...core, guard: { callTx: (o: any) => { const { privateStateId, contractAddress, ...rest } = o; void privateStateId; void contractAddress; return run(rest); } }, ...at, circuitId: 'reveal', compiledContract: {}, args: circuit === 'batch' ? args : [args[0]], log: () => {}, ...Object.fromEntries(SHOWS.map((s) => [s, (e: any, more: any) => { showed.push({ what: s, e, more }); }])) };
    const found = await make(Object.keys(deps), `${CATCH.replace('const found = await', 'var FOUND, found = FOUND = await')}\nreturn FOUND;`)(...Object.values(deps)); return { showed, found };
  }
  stop() { super.stop(); for (const m of this.machines) { m.d.life.dead = true; } rmSync(this.scratch, { recursive: true, force: true }); }
}
// what a dead process still wanted: its store and its folder refuse, and nobody is there to hear it
process.on('unhandledRejection', (e: any) => { if (!/this process is dead|ENOENT/.test(String(e?.message))) { console.log(`RED [unhandled] ${e?.stack ?? e}`); process.exitCode = 1; } });
export const file = (w: NodeWorld, name = 'a.cgbackup') => path.join(w.scratch, name);
void wait;
