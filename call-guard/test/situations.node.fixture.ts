// For test/situations.node.unit.ts: the world of the table (test/situations.fixture.ts) with every device a folder, opened by startCallGuardNode(): its own file
// journals, copies, locks and liveness, as they are made there. Around each of them stands the device's Life, so that a process can die before any one of its writes.
// The official store stays in memory (its writes are steps of the same Life): test/node.files.unit.ts and test/node.procs.unit.ts have it in its folder.
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { StartEnvironment, StartOptions } from '../start/index.ts';
import type { FileJournalStore } from '../src/journal/file.ts';
import type { JournalStore } from '../src/core/types.ts';
import type { CopyStore, LockManagerLike } from '../vault/index.ts';
import { startCallGuardNode } from '../start/node.ts';
import ts from 'typescript';
import { bare as bareText } from './start.fixture.ts';
import { Device, PW, type Life } from './deploy.fixture.ts';
import { DOCS, SPEC, codeOf, textCode, type Act, type Page } from './situations.fixture.ts';

process.removeAllListeners('warning'); // (one disk, and many pages that listen to the one window of this process)
const ALL = mkdtempSync(path.join(tmpdir(), 'cg-situations-')); process.on('exit', () => rmSync(ALL, { recursive: true, force: true }));
const folders = new WeakMap<Device, string>(); let made = 0;
export const folderOf = (d: Device): string => { let f = folders.get(d); if (!f) folders.set(d, f = path.join(ALL, `device-${++made}`)); return f; };
const rootOf = (d: Device) => path.join(folderOf(d), 'unit-dapp-call-guard');

/** Before each write one step, with the names of test/deploy.fixture.ts; a dead process reads nothing either. */
function journalOf(inner: FileJournalStore, life: Life, name: string, dir: string): JournalStore {
  const step = (e: any) => (e.landed ? 'landed' : e.refused ? 'refused' : e.phase);
  return new Proxy(inner, {
    get: (j: any, k) => ({
      create: async (e: any) => { life.step(`${name} create ${e.phase}`); return j.create(e); }, put: async (e: any) => { life.step(`${name} put ${step(e)}`); return j.put(e); }, remove: async (...a: any[]) => { life.step(`${name} remove`); return j.remove(...a); },
      get: async (key: string) => { life.live(); return j.get(key); }, list: async () => { life.live(); return j.list(); }, hold: async (key: string) => { life.live(); return j.hold(key); },
    } as any)[k] ?? (typeof j[k] === 'function' ? j[k].bind(j) : j[k]),
    /** `d.journal.m = new Map()`: it was all deleted under the page. */ set: (_j, k) => { if (k === 'm') for (const f of readdirSync(dir)) if (f.endsWith('.entry')) rmSync(path.join(dir, f)); return true; },
  }) as JournalStore;
}
const locksOf = (l: LockManagerLike, life: Life): LockManagerLike => ({ request: async (n, o, cb) => { life.live(); return l.request(n, o, async (x) => { life.live(); return cb(x); }); }, query: () => l.query!() });
const copiesOf = (c: CopyStore, life: Life): CopyStore => ({ get: async (k) => { life.live(); return c.get(k); }, kept: async (k) => { life.live(); return c.kept!(k); }, put: async (...a) => { life.step('copy'); return c.put(...a); } });

/** Inside of it every start gives the password in the other Unicode form of its letters (a-nfc). */
export const forms = new AsyncLocalStorage<{ n: number }>(); const typed = 'Contraseña-Ünïque-7391', FORM = ['NFD', 'NFC'] as const;
const passwordNow = () => { const f = forms.getStore(); return f ? typed.normalize(FORM[f.n++ % 2]) : PW; };
Device.node = {
  start(d, opts: StartOptions, env: StartEnvironment) {
    const { life } = d, { journal: _j, deployJournal: _d, transferJournal: _t, liveness: _l, locks: _k, copies: _c, keys: _y, password: _p, ...rest } = env; // (this path makes them itself)
    return startCallGuardNode({ ...opts, dir: folderOf(d), password: passwordNow(), screen: false }, { ...rest, wrap: (m) => {
      const j = (x: JournalStore, name: string, sub: string) => journalOf(x as FileJournalStore, life, name, path.join(rootOf(d), sub)), live = m.liveness!;
      const mine = { journal: j(m.journal!, 'calls', 'journal'), deployJournal: j(m.deployJournal!, 'deploys', 'deploys'), transferJournal: j(m.transferJournal!, 'pays', 'payments') };
      d.journal = mine.journal as any; d.deploys = mine.deployJournal as any; if ('pays' in d) (d as any).pays = mine.transferJournal;
      return { ...m, ...mine, locks: locksOf(m.locks!, life), copies: copiesOf(m.copies!, life), liveness: { ...live, withLock: async (key, fn) => { life.live(); return live.withLock(key, fn); } } };
    } });
  },
  /** The process ended: its files stay, and the system let go of its locks (here one process plays all of them, so they are taken away by hand). */
  heir(from, to) {
    folders.set(to, folderOf(from)); const root = rootOf(from), q = path.join(root, 'locks', 'q');
    for (const f of existsSync(q) ? readdirSync(q) : []) rmSync(path.join(q, f), { force: true });
    for (const sub of ['journal', 'deploys', 'payments']) for (const f of existsSync(path.join(root, sub)) ? readdirSync(path.join(root, sub)) : []) if (/\.(hold|lock|brk)$/.test(f)) rmSync(path.join(root, sub, f), { force: true });
  },
};

// ---------------------------------------------------------------- the example of docs/START-NODE.md, as it stands, in such a process
const EXAMPLE = ts.transpile(/```ts\n([\s\S]*?)```/.exec(readFileSync(new URL('../docs/START-NODE.md', import.meta.url), 'utf8'))![1].replace(/^import .*\n/, ''), { target: ts.ScriptTarget.ES2022 }), Fn = Object.getPrototypeOf(async () => {}).constructor;
const apps = new WeakMap<Page, { vote(n: bigint): Promise<any>; log: string[] }>();
export const NODE_DOCS: Act = { ...DOCS, timing: undefined, ready: undefined,
  prep: async (_w, p, fresh) => {
    const log: string[] = [], hear = (list: any[], f: (...x: any[]) => void) => { const push = list.push.bind(list); list.push = (...x: any[]) => { const n = push(...x); f(...x); return n; }; };
    const names: Record<string, unknown> = {
      startCallGuardNode: async (o: any) => { hear(p.s.rows, (...rs) => o.onChange(rs)); return p.s; }, process: { env: {}, argv: fresh ? ['--new'] : [] }, providers: {}, INDEXER_GRAPHQL_URL: 'http://indexer.test',
      contractAddress: SPEC.contractAddress, compiledContract: SPEC.compiledContract, freshPrivateState: () => ({ votes: 0, secret: 's' }), log: (x: string) => { log.push(x); },
    };
    let app: any; try { app = await new Fn(...Object.keys(names), `${EXAMPLE}\nreturn { vote };`)(...Object.values(names)); } catch (e: any) { throw Object.assign(new Error(`the app did not join: ${log.at(-1)}`, { cause: e }), { said: textCode(log.at(-1) ?? '') }); } apps.set(p, { ...app, log });
  },
  press: async (_w, p, n = 1) => { const a = apps.get(p)!, from = a.log.length, r = await a.vote(BigInt(n)); assert.ok(a.log.slice(from).some((x) => (r.ok ? x === '반영됐어요.' : x === r.advice.text)), `the log has ${JSON.stringify(a.log.slice(from))}, the call said ${codeOf(r)}`); return r; },
  told: (_w, p) => apps.get(p)!.log.map((y) => textCode(bareText(y))).find((c) => c === 'saved' || c === 'refused-landed'),
};
