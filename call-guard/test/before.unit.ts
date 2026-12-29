// I388-I390: an app that used midnight-js alone (its own levelPrivateStateProvider), or call-guard's pieces with names of its own, is not begun beside its old data by itself. The real store of midnight-js writes
// the data here: over browser-level in the browser, in a folder in Node.   node test/before.unit.ts [part of a name]
import { Browser } from './aside.fixture.ts';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { BrowserLevel } from 'browser-level';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { fresh } from './backup-first.fixture.ts';
import { sent } from './deploy.fixture.ts';
import { handed, openNode } from './node.fixture.ts';
import { ADDR, COIN, PSID, PW, memoryWorld } from './start.fixture.ts';
import { StartError } from '../start/index.ts';
import { SAY } from '../start/advice.ts';
import { MIDNIGHT, OldStoreError } from '../start/older.ts';
import { IndexedDbJournalStore } from '../src/browser.ts';
import { FileJournalStore } from '../src/index.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const official = (db?: string, page = true): any => levelPrivateStateProvider({ ...(db ? { midnightDbName: db } : {}), accountId: 'acct', privateStoragePasswordProvider: () => PW, ...(page ? { levelFactory: (n: string) => new BrowserLevel(n) as any } : {}) } as any).forContract(ADDR as any);
const forget = (name: string) => new Promise<void>((y, n) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = () => y(); r.onerror = () => n(r.error); });
const all = async () => (await indexedDB.databases()).map((x) => x.name!).sort();
const rows = async (db: string) => { const d: IDBDatabase = await new Promise((y, n) => { const r = indexedDB.open(db); r.onsuccess = () => y(r.result); r.onerror = () => n(r.error); }), out: string[] = []; for (const s of Array.from(d.objectStoreNames)) for (const q of ['getAllKeys', 'getAll'] as const) out.push(JSON.stringify(await new Promise((y) => { const r = d.transaction(s).objectStore(s)[q](); r.onsuccess = () => y((r.result as unknown[]).map((v) => (v instanceof Uint8Array || v instanceof ArrayBuffer ? Buffer.from(v as Uint8Array).toString('hex') : v))); }))); d.close(); return out.join(); };
const DB = `level-js-${MIDNIGHT}`;
/** Refused, as often as it is opened; the sentence; nothing made, nothing changed, no store of this version opened; and no "OK". */
async function refused(b: Browser, names: string[], opts = {}): Promise<void> {
  const was = await all(); for (let i = 0; i < 2; i++) {
    const e = await b.refused(opts); assert.deepEqual([e.advice.kind, e.advice.code, e.advice.text], ['show', 'unreadable', SAY.oldStore[b.lang]]); assert.equal(e.setAside, undefined, 'a person cannot decide that');
    const cause = (e as { cause?: unknown }).cause; assert.ok(cause instanceof OldStoreError, String(cause)); assert.deepEqual(cause.names, names); assert.match(cause.message, /startAsNewBeside/);
  }
  assert.deepEqual(await all(), was, 'a database was made or taken away'); assert.equal(b.levels.size, 0); assert.equal(sent(b.io).length, 0);
}

test('I388 browser: the store of midnight-js under its own name: refused in both languages, also without databases(), and its data is as it was', async () => {
  const old = official(); await old.set(PSID, { votes: 3 }); await old.setSigningKey?.(ADDR, 'ab'.repeat(32)); const was = await rows(DB);
  for (const lang of ['ko', 'en'] as const) { const b = new Browser(memoryWorld()); b.lang = lang; await refused(b, [MIDNIGHT]); }
  const real = IDBFactory.prototype.databases, b = new Browser(memoryWorld()); (IDBFactory.prototype as any).databases = async () => { throw new Error('not here'); }; try { assert.equal((await b.refused()).advice.text, SAY.oldStore.en); } finally { IDBFactory.prototype.databases = real; }
  assert.equal(await rows(DB), was); assert.deepEqual(await old.get(PSID), { votes: 3 }, 'the old app goes on'); await forget(DB);
});
test('I388 browser: names of its own: the store and the journal of createCallGuard, named in oldStores', async () => {
  const b = new Browser(memoryWorld()), store = `${b.name}-own`, journal = `${b.name}-calls`, o = { oldStores: [store, journal, `${b.name}-never`] };
  await official(store).set(PSID, { votes: 1 }); const j = new IndexedDbJournalStore(journal, PW); await j.create({ key: 'k', id: 'i', contractAddress: ADDR, circuitId: 'vote', phase: 'proving' } as any); (j as any).close?.();
  await refused(b, [store, journal], o); await forget(`level-js-${store}`); await refused(b, [journal], o);
});
test('I389 browser: only the names in startAsNewBeside are passed over; then it begins, sends, and the old data is not touched; begun once, nobody is asked again', async () => {
  await official().set(PSID, { votes: 3 }); const b = new Browser(memoryWorld()), own = `${b.name}-own`; await official(own).set(PSID, { votes: 1 }); const was = [await rows(DB), await rows(`level-js-${own}`)];
  await refused(b, [own], { oldStores: [own], startAsNewBeside: [MIDNIGHT] }); await refused(b, [MIDNIGHT], { oldStores: [own], startAsNewBeside: [own] });
  for (const bad of [true, MIDNIGHT, [''], [1], {}]) await assert.rejects(b.start({ startAsNewBeside: bad } as any), /startAsNewBeside is a list of names/); await assert.rejects(b.start({ oldStores: 'x' } as any), /oldStores is a list of names/); assert.equal(b.levels.size, 0);
  const s = await b.start({ oldStores: [own], startAsNewBeside: [MIDNIGHT, own] }); await b.ready(s); assert.ok((await (await fresh(s)).vote(1n)).ok); await s.close(); assert.equal(sent(b.io).length, 1); assert.deepEqual([await rows(DB), await rows(`level-js-${own}`)], was);
  await (await b.start()).close(); await forget(DB);
});
test('I389: join(spec, { adopt }) of the versions tried before 0.2.0 is an error of the code, and not a silent "no data here"', async () => {
  const s = await new Browser(memoryWorld()).start(); await assert.rejects(s.join({ contractAddress: ADDR, privateStateId: PSID, compiledContract: {} } as any, { adopt: async () => null } as any), /adopt.* is not in this version/); await s.close();
});
test('I390 browser: a visitor who never took part (a store that is empty, or was only looked at) begins', async () => {
  const l = new BrowserLevel(MIDNIGHT); await l.open(); await l.close(); await (await new Browser(memoryWorld()).start()).close(); await forget(DB);
  assert.equal(await official().get(PSID), null); await official().set('x', 1); await official().remove('x'); assert.notEqual(await rows(DB), '[],[]', 'only the note of its encryption is left'); await (await new Browser(memoryWorld()).start()).close(); await forget(DB);
});
test('I390 browser: held by another tab, another app\'s, unreadable, without an answer, or about to be deleted: never taken for empty', async () => {
  const l = new BrowserLevel(MIDNIGHT); await l.open(); await l.put('theirs', 'x'); await refused(new Browser(memoryWorld()), [MIDNIGHT]); await l.close(); // (open there; and rows that are no states of midnight-js)
  const real = IDBFactory.prototype.open, one = async (as: (r: any) => void) => { (IDBFactory.prototype as any).open = function (n: string, v?: number) { if (n !== DB) return real.call(this, n, v); const r: any = {}; setTimeout(() => as(r), 1); return r; }; try { assert.equal((await new Browser(memoryWorld()).refused()).advice.text, SAY.oldStore.en); } finally { IDBFactory.prototype.open = real; } };
  await one((r) => r.onerror()); await one((r) => r.onblocked()); await one(() => {}); await one((r) => { r.result = { objectStoreNames: ['a'], transaction() { throw new Error('damaged'); }, close() {} }; r.onsuccess(); });
  assert.equal(await rows(DB).then((x) => x.length > 5), true); await forget(DB); await (await new Browser(memoryWorld()).start()).close();
});

const node = async (run: (x: { top: string; dir: string; cwd: string; o: any }) => Promise<void>) => {
  const top = mkdtempSync(path.join(tmpdir(), 'cg-before-')), was = process.cwd(), dir = path.join(top, 'data'), cwd = path.join(top, 'cwd'), world = path.join(top, 'world'); for (const d of [cwd, world, dir]) mkdirSync(d); process.chdir(cwd);
  try { await run({ top, dir, cwd, o: { world, dir } }); } finally { process.chdir(was); rmSync(top, { recursive: true, force: true }); }
};
const files = (top: string) => readdirSync(top, { recursive: true }).map(String).filter((x) => !x.startsWith('world')).sort().map((x) => { const f = path.join(top, x); return statSync(f).isDirectory() ? x : `${x} ${readFileSync(f).toString('base64')}`; });
const stops = async (top: string, o: any, opts: any, at: string) => { const was = files(top); for (let i = 0; i < 2; i++) { const e: any = await openNode(o, { backup: 'remind', ...opts }).then((s) => { s.stop(); return null; }, (x) => x); assert.ok(e instanceof StartError, `it started, or: ${e}`); assert.deepEqual([e.advice.kind, e.advice.code], ['show', 'unreadable']); assert.match(e.advice.text, /cannot bring it over, so it did not start[^]*startAsNewBeside/); assert.ok(e.advice.text.endsWith(at), e.advice.text); assert.equal(e.setAside, undefined); } assert.deepEqual(files(top), was, 'something was made or changed'); assert.equal(handed(o.world).length, 0); };
test('I388 Node: the folder midnight-js makes where the program is started, in dir, one below it, and by a path of its own; held open by the old program; with the option it begins and the folder stays', async () => {
  for (const at of ['cwd', 'dir', 'below', 'path'] as const) await node(async ({ top, dir, cwd, o }) => {
    const folder = path.join(at === 'cwd' ? cwd : at === 'dir' ? dir : at === 'below' ? path.join(dir, 'x') : path.join(top, 'other'), at === 'path' ? 'own' : MIDNIGHT); mkdirSync(path.dirname(folder), { recursive: true }); const old = official(folder, false); await old.set(PSID, { votes: 1 });
    const name = at === 'path' ? folder : MIDNIGHT, opts = at === 'path' ? { oldStores: [folder] } : {}; await stops(top, o, opts, folder);
    const { ClassicLevel } = await import('classic-level'), l = new ClassicLevel(folder); await l.open(); await stops(top, o, opts, folder); await l.close(); const was = files(folder);
    const s = await openNode(o, { backup: 'remind', ...opts, startAsNewBeside: [name] }); await s.close(); assert.deepEqual(files(folder), was); await (await openNode(o, { backup: 'remind', ...opts })).close(); assert.deepEqual(await old.get(PSID), { votes: 1 });
  });
});
test('I390 Node: a journal folder of createCallGuard, a folder that cannot be read; an empty one and one LevelDB only made are nobody\'s data', async () => {
  await node(async ({ top, cwd, o }) => { const j = new FileJournalStore(path.join(cwd, 'calls'), PW), opts = { oldStores: ['calls'] }; void j; assert.ok(existsSync(path.join(cwd, 'calls', 'salt'))); await (await openNode({ ...o, dir: path.join(top, 'one') }, { backup: 'remind', ...opts })).close(); writeFileSync(path.join(cwd, 'calls', 'k.entry'), 'x'); await stops(top, o, opts, path.join(cwd, 'calls')); });
  await node(async ({ top, cwd, o }) => { writeFileSync(path.join(cwd, MIDNIGHT), 'no folder'); await stops(top, o, {}, path.join(cwd, MIDNIGHT)); });
  if (process.getuid?.() !== 0) await node(async ({ top, cwd, o }) => { const f = path.join(cwd, MIDNIGHT); mkdirSync(f); chmodSync(f, 0); try { await assert.rejects(openNode(o, { backup: 'remind' }), (e: any) => e instanceof StartError && e.advice.code === 'unreadable'); } finally { chmodSync(f, 0o700); } void top; });
  await node(async ({ cwd, o }) => { mkdirSync(path.join(cwd, MIDNIGHT)); await (await openNode(o, { backup: 'remind' })).close(); });
  await node(async ({ cwd, o }) => { const { ClassicLevel } = await import('classic-level'), l = new ClassicLevel(path.join(cwd, MIDNIGHT)); await l.open(); await l.close(); await (await openNode(o, { backup: 'remind' })).close(); });
});

for (const [name, f] of tests) { const t = performance.now(); try { await f(); console.log(`ok ${name} (${Math.round(performance.now() - t)} ms)`); } catch (e) { console.log(`FAIL ${name}`); console.log(e); process.exitCode = 1; } }
console.log(`before: ${tests.length} parts`); process.exit();
