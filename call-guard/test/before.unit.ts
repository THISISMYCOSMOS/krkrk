// I388-I390: a contract is not joined beside what an app that used midnight-js alone (its own levelPrivateStateProvider), or call-guard's pieces with names of its own, kept of it. Another app at the same place
// is in nobody's way. The real store of midnight-js writes the data here: over browser-level in the browser, in a folder in Node.   node test/before.unit.ts [part of a name]
import { Browser } from './aside.fixture.ts';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { BrowserLevel } from 'browser-level';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { fresh, SPEC } from './backup-first.fixture.ts';
import { sent } from './deploy.fixture.ts';
import { Contracts, drawKey, nameOf } from './authority.fixture.ts';
import { SPEC as NODE_SPEC, handed, openNode } from './node.fixture.ts';
import { ADDR, COIN, PSID, PW, memoryWorld } from './start.fixture.ts';
import type { JoinSpec, StartSession } from '../start/index.ts';
import { keyOf } from '../src/index.ts';
import { SAY } from '../start/advice.ts';
import { MIDNIGHT, OldStoreError, rowsSay } from '../start/older.ts';
import { IndexedDbJournalStore } from '../src/browser.ts';
import { FileJournalStore } from '../src/index.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const OTHER = 'b2'.repeat(32), NO_ID: JoinSpec = { contractAddress: ADDR, compiledContract: SPEC.compiledContract };
const official = (db?: string, page = true, address = ADDR): any => levelPrivateStateProvider({ ...(db ? { midnightDbName: db } : {}), accountId: 'acct', privateStoragePasswordProvider: () => PW, ...(page ? { levelFactory: (n: string) => new BrowserLevel(n) as any } : {}) } as any).forContract(address as any);
const forget = (name: string) => new Promise<void>((y, n) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = () => y(); r.onerror = () => n(r.error); });
const all = async () => (await indexedDB.databases()).map((x) => x.name!).sort();
const rows = async (db: string) => { const d: IDBDatabase = await new Promise((y, n) => { const r = indexedDB.open(db); r.onsuccess = () => y(r.result); r.onerror = () => n(r.error); }), out: string[] = []; for (const s of Array.from(d.objectStoreNames)) for (const q of ['getAllKeys', 'getAll'] as const) out.push(JSON.stringify(await new Promise((y) => { const r = d.transaction(s).objectStore(s)[q](); r.onsuccess = () => y((r.result as unknown[]).map((v) => (v instanceof Uint8Array || v instanceof ArrayBuffer ? Buffer.from(v as Uint8Array).toString('hex') : v))); }))); d.close(); return out.join(); };
const DB = `level-js-${MIDNIGHT}`;
/** The app starts; join() and joinAsNew() of this contract are refused, as often as they are asked, with the sentence; nothing is stored or sent for it, and the old rows are as they were. */
async function refused(b: Browser, names: string[], opts = {}, sure = true, spec: JoinSpec = SPEC): Promise<void> {
  const s = await b.start(opts), was = await all(); try {
    for (let i = 0; i < 2; i++) for (const r of [await s.join(spec), await s.joinAsNew(spec, spec.privateStateId ? { votes: 0, secret: 'new' } : undefined)]) {
      assert.ok(!r.ok, 'joined beside the data of the app before'); assert.deepEqual([r.advice.kind, r.advice.code, r.advice.text], ['show', 'unreadable', SAY[sure ? 'oldStore' : 'oldStoreUnread'][b.lang]]);
      const e = r.error as OldStoreError; assert.ok(e instanceof OldStoreError, String(e)); assert.deepEqual([e.names, e.sure], [names, sure]); assert.ok(e.message.includes(`startAsNewBeside: ${JSON.stringify(names)}`), e.message);
    }
    assert.deepEqual((await s.vault.list()).entries, []); assert.deepEqual(await all(), was, 'a database was made or taken away'); assert.equal(sent(b.io).length, 0);
  } finally { await s.close(); }
}
/** Nothing is in the way: the contract is new to this device, is joined as new, and a request goes. */
const free = async (b: Browser, opts = {}, spec: JoinSpec = SPEC): Promise<void> => { const s = await b.start(opts); await b.ready(s); const j = await s.join(spec); assert.ok(!j.ok); assert.equal(j.advice.code, 'state-missing', j.advice.text); assert.ok((await (await fresh(s, spec as typeof SPEC)).vote(1n)).ok); await s.close(); };

test('I388 browser: the store of midnight-js under its own name: join() and joinAsNew() are refused in both languages, also without databases(), and its data is as it was', async () => {
  const old = official(); await old.set(PSID, { votes: 3 }); const was = await rows(DB);
  for (const lang of ['ko', 'en'] as const) { const b = new Browser(memoryWorld()); b.lang = lang; await refused(b, [MIDNIGHT]); }
  const real = IDBFactory.prototype.databases, b = new Browser(memoryWorld()), s = await b.start(); (IDBFactory.prototype as any).databases = async () => { throw new Error('not here'); }; try { const j = await s.join(SPEC); assert.ok(!j.ok); assert.equal(j.advice.text, SAY.oldStore.en); } finally { IDBFactory.prototype.databases = real; await s.close(); }
  assert.equal(await rows(DB), was); assert.deepEqual(await old.get(PSID), { votes: 3 }, 'the old app goes on'); await forget(DB);
});
test('I388 browser: only the signing key of the contract is there, or its data under another id: the same, also for a contract without private state', async () => {
  const p: any = levelPrivateStateProvider({ accountId: 'acct', privateStoragePasswordProvider: () => PW, levelFactory: (n: string) => new BrowserLevel(n) as any } as any); await p.setSigningKey(ADDR, 'ab'.repeat(32)); await refused(new Browser(memoryWorld()), [MIDNIGHT]); await refused(new Browser(memoryWorld()), [MIDNIGHT], {}, true, NO_ID); await forget(DB);
  await official().set('another-id', { votes: 3 }); await refused(new Browser(memoryWorld()), [MIDNIGHT]); await refused(new Browser(memoryWorld()), [MIDNIGHT], {}, true, NO_ID); await forget(DB);
});
test('I388 browser: another app at the same address (localhost) uses midnight-js under the same name, also with the same private state id: nobody is stopped, and its data is not touched', async () => {
  const theirs = official(undefined, true, OTHER); await theirs.set(PSID, { votes: 9 }); await theirs.set('x', 1); const was = await rows(DB);
  await free(new Browser(memoryWorld())); const s = await new Browser(memoryWorld()).start(), j = await s.join(NO_ID); assert.ok(j.ok, (j as any).advice?.text); await s.close();
  assert.equal(await rows(DB), was); assert.deepEqual(await theirs.get(PSID), { votes: 9 }); await official().set(PSID, { votes: 3 }); await refused(new Browser(memoryWorld()), [MIDNIGHT]); await forget(DB);
});
test('I388 browser: once this version holds the data of the contract, the old store is not asked any more', async () => {
  const b = new Browser(memoryWorld()); await free(b); await official().set(PSID, { votes: 3 }); const s = await b.start(), j = await s.join(SPEC); assert.ok(j.ok, (j as any).advice?.text); await s.close(); await forget(DB);
});
test('I388 browser: names of its own: the store and the journal of createCallGuard, named in oldStores; a journal whose rows can be of a scope of the app is not said to be another contract\'s', async () => {
  const b = new Browser(memoryWorld()), store = `${b.name}-own`, journal = `${b.name}-calls`, o = { oldStores: [store, journal, `${b.name}-never`] }, put = async (key: string) => { const j = new IndexedDbJournalStore(journal, PW); await j.create({ key, id: 'i', contractAddress: ADDR, circuitId: 'vote', phase: 'proving' } as any); (j as any).close?.(); };
  await official(store).set(PSID, { votes: 1 }); await put(keyOf(ADDR, PSID)); await refused(b, [store, journal], o); await forget(`level-js-${store}`); await refused(b, [journal], o); await forget(journal);
  await put(keyOf(ADDR, PSID, 'a scope')); await refused(b, [journal], o, false); await forget(journal); await free(b, o);
  // not named in oldStores: found where a row names the contract, and then only
  await official(store).set(PSID, { votes: 1 }); await refused(new Browser(memoryWorld()), [store]); await free(new Browser(memoryWorld()), { startAsNewBeside: [store] }); await forget(`level-js-${store}`);
  await put(keyOf(ADDR, PSID)); await refused(new Browser(memoryWorld()), [journal]); await forget(journal); await put(keyOf(OTHER, PSID)); await official(store, true, OTHER).set(PSID, { votes: 1 }); await free(new Browser(memoryWorld())); await forget(journal); await forget(`level-js-${store}`);
});
test('I904 browser: a store nobody named, of which nobody can say whose it is: nobody is stopped, and the developer hears its name, once in a page', async () => {
  const said: string[] = [], on = (w: any) => { if (w.code === 'CALL_GUARD_OLD_STORE') said.push(w.message); }; process.on('warning', on); const b = new Browser(memoryWorld()), journal = `${b.name}-calls-journal`, j = new IndexedDbJournalStore(journal, PW); await j.create({ key: keyOf(ADDR, PSID, 'a scope'), id: 'i', contractAddress: ADDR, circuitId: 'vote', phase: 'proving' } as any); (j as any).close?.();
  const s = await b.start(); for (let i = 0; i < 2; i++) { const x = await s.join(SPEC); assert.ok(!x.ok); assert.equal(x.advice.code, 'state-missing', x.advice.text); } await new Promise((r) => setTimeout(r, 10)); assert.equal(said.length, 1, said.join()); assert.ok(said[0].includes(`"${journal}"`) && said[0].includes('oldStores'), said[0]); await s.close();
  await forget(journal); await official(`${b.name}-other`, true, OTHER).set(PSID, { votes: 1 }); const t = await new Browser(memoryWorld()).start(); await t.join(SPEC); await new Promise((r) => setTimeout(r, 10)); assert.equal(said.length, 1, 'one that names another contract is told of to nobody'); await t.close(); await forget(`level-js-${b.name}-other`); process.off('warning', on);
});
test('I490 browser: an old store whose name only looks like one of this version is seen; what this version made itself, for this app or another one here, is in nobody\'s way', async () => {
  for (const name of ['votes-call-guard', 'call-guard', 'my-call-guard-journal', 'votes-call-guard@v1', 'votes-call-guard@undeployed-journal']) { await official(name).set(PSID, { votes: 3 }); await refused(new Browser(memoryWorld()), [name]); await free(new Browser(memoryWorld()), { startAsNewBeside: [name] }); await forget(`level-js-${name}`); }
  const real = (n: string) => new BrowserLevel(n) as any, io = memoryWorld(), one = new Browser(io), s = await one.start({}, { levelFactory: real }); await one.ready(s); assert.ok((await (await fresh(s)).vote(1n)).ok); await s.close(); assert.ok((await all()).includes(`level-js-${one.name}-call-guard@undeployed`));
  const two = new Browser(memoryWorld()), t = await two.start({}, { levelFactory: real }), j = await t.join(SPEC); assert.ok(!j.ok); assert.equal(j.advice.code, 'state-missing', 'the set of another app of this version'); await t.close();
  const u = await one.start({}, { levelFactory: real }), k = await u.join({ ...SPEC, privateStateId: 'another' }); assert.ok(!k.ok); assert.equal(k.advice.code, 'state-missing', 'its own set'); await u.close();
});
test('I491 browser: a contract without private state that this version has joined stays joined when midnight-js writes a row of it; one it never joined is still refused', async () => {
  const b = new Browser(memoryWorld()); let s = await b.start(), j = await s.join(NO_ID); assert.ok(j.ok); await s.close(); const p: any = levelPrivateStateProvider({ accountId: 'acct', privateStoragePasswordProvider: () => PW, levelFactory: (n: string) => new BrowserLevel(n) as any } as any); await p.setSigningKey(ADDR, 'ab'.repeat(32)); await p.setSigningKey(OTHER, 'ab'.repeat(32));
  s = await b.start(); for (const r of [await s.join(NO_ID), await s.joinAsNew(NO_ID), await s.join({ ...NO_ID, contractAddress: ADDR.toUpperCase() })]) assert.ok(r.ok, (r as any).advice?.text); const q = await s.join({ ...NO_ID, contractAddress: OTHER }); assert.ok(!q.ok); assert.equal(q.advice.text, SAY.oldStore.en); assert.deepEqual((await s.vault.list()).entries, []); await s.close(); await refused(new Browser(memoryWorld()), [MIDNIGHT], {}, true, NO_ID); await forget(DB);
});
test('I492 browser: replaceAuthority() where only the store of before has the key does not say that this device has none; where nothing is, it does', async () => {
  const io = memoryWorld(), c = new Contracts(io), key = drawKey(), b = new Browser(io), spec = { contractAddress: ADDR, compiledContract: SPEC.compiledContract }; c.at.set(ADDR, { key: nameOf(key), counter: 0n });
  const s = await b.start({ backup: 'remind' }, { authority: c.tools() }), none = await s.replaceAuthority(spec); assert.ok(!none.ok); assert.equal(none.advice.text, SAY.keyNotOpened.en);
  const p: any = levelPrivateStateProvider({ accountId: 'acct', privateStoragePasswordProvider: () => PW, levelFactory: (n: string) => new BrowserLevel(n) as any } as any); await p.setSigningKey(ADDR, key); const r = await s.replaceAuthority(spec); assert.ok(!r.ok); assert.equal(r.advice.text, SAY.oldStore.en); assert.equal(sent(io).length, 0); await s.close(); await forget(DB);
});
test('I389 browser: only the names in startAsNewBeside are passed over; then it joins, sends, and the old data is not touched', async () => {
  await official().set(PSID, { votes: 3 }); const b = new Browser(memoryWorld()), own = `${b.name}-own`; await official(own).set(PSID, { votes: 1 }); const was = [await rows(DB), await rows(`level-js-${own}`)];
  await refused(b, [own], { oldStores: [own], startAsNewBeside: [MIDNIGHT] }); await refused(b, [MIDNIGHT], { oldStores: [own], startAsNewBeside: [own] });
  for (const bad of [true, MIDNIGHT, [''], [1], {}]) await assert.rejects(b.start({ startAsNewBeside: bad } as any), /startAsNewBeside is a list of names/); await assert.rejects(b.start({ oldStores: 'x' } as any), /oldStores is a list of names/);
  await free(b, { oldStores: [own], startAsNewBeside: [MIDNIGHT, own] }); assert.equal(sent(b.io).length, 1); assert.deepEqual([await rows(DB), await rows(`level-js-${own}`)], was); await forget(DB); await forget(`level-js-${own}`);
});
test('I389: join(spec, { adopt }) of the versions tried before 0.2.0 is an error of the code, and not a silent "no data here"', async () => {
  const s = await new Browser(memoryWorld()).start(); await assert.rejects(s.join(SPEC, { adopt: async () => null } as any), /adopt.* is not in this version/); await s.close();
});
test('I390 browser: a visitor who never took part (a store that is empty, or was only looked at) joins', async () => {
  const l = new BrowserLevel(MIDNIGHT); await l.open(); await l.close(); await free(new Browser(memoryWorld())); await forget(DB);
  assert.equal(await official().get(PSID), null); await official().set('x', 1); await official().remove('x'); assert.notEqual(await rows(DB), '[],[]', 'only the note of its encryption is left'); await free(new Browser(memoryWorld())); await forget(DB);
});
test('I390 browser: rows that say nothing, no answer, blocked, unreadable: never taken for empty, and said as "could not be checked"', async () => {
  const l = new BrowserLevel(MIDNIGHT); await l.open(); await l.put('theirs', 'x'); await refused(new Browser(memoryWorld()), [MIDNIGHT], {}, false); await refused(new Browser(memoryWorld()), [MIDNIGHT], { startAsNewBeside: ['another'] }, false); await free(new Browser(memoryWorld()), { startAsNewBeside: [MIDNIGHT] }); await l.close(); // (open there; and rows that are no states of midnight-js)
  const real = IDBFactory.prototype.open, one = async (as: (r: any) => void) => { const s = await new Browser(memoryWorld()).start(); (IDBFactory.prototype as any).open = function (n: string, v?: number) { if (n !== DB) return real.call(this, n, v); const r: any = {}; setTimeout(() => as(r), 1); return r; }; try { const j = await s.join(SPEC); assert.ok(!j.ok); assert.equal(j.advice.text, SAY.oldStoreUnread.en); } finally { IDBFactory.prototype.open = real; await s.close(); } };
  await one((r) => r.onerror()); await one((r) => r.onblocked()); await one(() => {}); await one((r) => { r.result = { objectStoreNames: ['a'], transaction() { throw new Error('damaged'); }, close() {} }; r.onsuccess(); });
  assert.equal(await rows(DB).then((x) => x.length > 5), true); await forget(DB); await free(new Browser(memoryWorld()));
});
test('I390: what the names of the rows say', async () => {
  const at = { contractAddress: ADDR, privateStateId: PSID }, says = (...k: string[]) => rowsSay(k, at), S = '!private-states:ab!';
  assert.equal(says(), 'none'); assert.equal(rowsSay(null, at), 'unsure'); assert.equal(says('salt', `${S}__midnight_encryption_metadata__`), 'none'); assert.equal(says(`${S}${ADDR.toUpperCase()}:${PSID}`), 'here'); assert.equal(says(`!signing-keys:ab!0x${ADDR}`), 'here');
  assert.equal(says(`${S}${PSID}`), 'here', 'a version of midnight-js that kept no contract in the name'); assert.equal(says(`${S}another`), 'none'); assert.equal(says(`${S}${OTHER}:${PSID}`), 'none'); assert.equal(says(`${S}${OTHER}:${PSID}`, `${S}${ADDR}:x`), 'here');
  assert.equal(says(keyOf(ADDR, PSID)), 'here'); assert.equal(says(`${keyOf(ADDR, PSID)}.r.a-1`, `${keyOf(ADDR, PSID)}#id`), 'here'); assert.equal(says(keyOf(OTHER, PSID)), 'unsure'); assert.equal(says(''), 'unsure');
});

const node = async (run: (x: { top: string; dir: string; cwd: string; o: any }) => Promise<void>) => {
  const top = mkdtempSync(path.join(tmpdir(), 'cg-before-')), was = process.cwd(), dir = path.join(top, 'data'), cwd = path.join(top, 'cwd'), world = path.join(top, 'world'); for (const d of [cwd, world, dir]) mkdirSync(d); process.chdir(cwd);
  try { await run({ top, dir, cwd, o: { world, dir } }); } finally { process.chdir(was); rmSync(top, { recursive: true, force: true }); }
};
const files = (top: string) => readdirSync(top, { recursive: true }).map(String).filter((x) => !x.startsWith('world') && !x.includes('-call-guard@')).sort().map((x) => { const f = path.join(top, x); return statSync(f).isDirectory() ? x : `${x} ${readFileSync(f).toString('base64')}`; });
const stops = async (top: string, o: any, opts: any, at: string, sure = true) => {
  const s = await openNode(o, { backup: 'remind', ...opts }); try { const was = files(top); for (let i = 0; i < 2; i++) for (const r of [await s.join(NODE_SPEC), await s.joinAsNew(NODE_SPEC, { votes: 0 })]) {
    assert.ok(!r.ok, 'joined beside the data of the app before'); assert.deepEqual([r.advice.kind, r.advice.code], ['show', 'unreadable']); assert.match(r.advice.text, sure ? /cannot bring it over, so it did not connect[^]*startAsNewBeside/ : /could not be checked[^]*startAsNewBeside/); assert.ok(r.advice.text.endsWith(at), r.advice.text);
  } assert.deepEqual((await s.vault.list()).entries, []); assert.deepEqual(files(top), was, 'something was made or changed'); assert.equal(handed(o.world).length, 0); } finally { await s.close(); }
};
const goes = async (o: any, opts: any = {}) => { const s: StartSession = await openNode(o, { backup: 'remind', ...opts }); try { const j = await s.join(NODE_SPEC); assert.ok(!j.ok); assert.equal(j.advice.code, 'state-missing', j.advice.text); assert.ok((await s.joinAsNew(NODE_SPEC, { votes: 0 })).ok); } finally { await s.close(); } };
const left = () => readdirSync(tmpdir()).filter((x) => x.startsWith('call-guard-look-')).length;
test('I388 Node: the folder midnight-js makes where the program is started, in dir, one below it, and by a path of its own; held open by the old program; with the option it joins and the folder stays', async () => {
  const had = left(); for (const at of ['cwd', 'dir', 'below', 'path'] as const) await node(async ({ top, dir, cwd, o }) => {
    const folder = path.join(at === 'cwd' ? cwd : at === 'dir' ? dir : at === 'below' ? path.join(dir, 'x') : path.join(top, 'other'), at === 'path' ? 'own' : MIDNIGHT); mkdirSync(path.dirname(folder), { recursive: true }); const old = official(folder, false); await old.set(PSID, { votes: 1 });
    const name = at === 'path' ? folder : MIDNIGHT, opts = at === 'path' ? { oldStores: [folder] } : {}; await stops(top, o, opts, folder);
    const { ClassicLevel } = await import('classic-level'), l = new ClassicLevel(folder); await l.open(); await stops(top, o, opts, folder); await l.close(); const was = files(folder);
    await goes(o, { ...opts, startAsNewBeside: [name] }); assert.deepEqual(files(folder), was); assert.deepEqual(await old.get(PSID), { votes: 1 });
  }); assert.equal(left(), had, 'a copy was left behind');
});
test('I388 Node: another program in the same folder uses midnight-js under the same name: nobody is stopped', async () => {
  await node(async ({ cwd, o }) => { const theirs = official(path.join(cwd, MIDNIGHT), false, OTHER); await theirs.set(PSID, { votes: 9 }); const was = files(cwd); await goes(o); assert.deepEqual(files(cwd), was); assert.deepEqual(await theirs.get(PSID), { votes: 9 }); });
  await node(async ({ top, cwd, o }) => { const own = path.join(cwd, 'own-name'); await official(own, false, OTHER).set(PSID, { votes: 9 }); await goes({ ...o, dir: path.join(top, 'one') }); await official(own, false).set(PSID, { votes: 1 }); await stops(top, o, {}, own); await goes(o, { startAsNewBeside: [own] }); }); // (a name nobody gave in oldStores)
  for (const name of ['votes-call-guard', 'votes-call-guard@v1']) await node(async ({ top, cwd, o }) => { const own = path.join(cwd, name); await official(own, false).set(PSID, { votes: 1 }); await stops(top, o, {}, own); }); // (I490)
});
test('I390 Node: a journal folder of createCallGuard, a folder that cannot be read or is damaged; an empty one and one LevelDB only made are nobody\'s data', async () => {
  await node(async ({ top, cwd, o }) => { const calls = path.join(cwd, 'calls'), opts = { oldStores: ['calls'] }; void new FileJournalStore(calls, PW); assert.ok(existsSync(path.join(calls, 'salt'))); await goes({ ...o, dir: path.join(top, 'one') }, opts); writeFileSync(path.join(calls, 'k.entry'), 'x'); await stops(top, o, opts, calls, false); writeFileSync(path.join(calls, `${keyOf(ADDR, PSID)}.entry`), 'x'); await stops(top, o, opts, calls); });
  await node(async ({ top, cwd, o }) => { writeFileSync(path.join(cwd, MIDNIGHT), 'no folder'); await stops(top, o, {}, path.join(cwd, MIDNIGHT), false); });
  await node(async ({ top, cwd, o }) => { const f = path.join(cwd, MIDNIGHT); await official(f, false, OTHER).set(PSID, { votes: 9 }); for (const x of readdirSync(f)) if (x.startsWith('MANIFEST')) writeFileSync(path.join(f, x), 'damaged'); await stops(top, o, {}, f, false); });
  if (process.getuid?.() !== 0) await node(async ({ cwd, o }) => { const f = path.join(cwd, MIDNIGHT); mkdirSync(f); chmodSync(f, 0); const s = await openNode(o, { backup: 'remind' }); try { const j = await s.join(NODE_SPEC); assert.ok(!j.ok); assert.match(j.advice.text, /could not be checked/); } finally { chmodSync(f, 0o700); await s.close(); } });
  await node(async ({ cwd, o }) => { mkdirSync(path.join(cwd, MIDNIGHT)); await goes(o); });
  await node(async ({ cwd, o }) => { const { ClassicLevel } = await import('classic-level'), l = new ClassicLevel(path.join(cwd, MIDNIGHT)); await l.open(); await l.close(); await goes(o); });
});
test('I702 Node: a disk that cannot be read just now is no old store: join() says to try again, nobody is told to name a folder, and nobody is told that there is no data; an old store that can be read is still said', async () => {
  const real = fs.readdirSync; let bad: ((p: string) => boolean) | undefined, code = 'EIO'; fs.readdirSync = ((p: any, ...a: any[]) => { if (bad?.(String(p))) throw Object.assign(new Error(`${code}: i/o error, scandir '${p}'`), { code, syscall: 'scandir', path: String(p) }); return (real as any)(p, ...a); }) as any; syncBuiltinESMExports();
  try {
    for (const why of ['EIO', 'EMFILE']) await node(async ({ top, cwd, o }) => { // nothing is there: the look at the folder by its name, and at dir itself
      const s = await openNode(o, { backup: 'remind' }); code = why; try {
        for (const at of [path.join(cwd, MIDNIGHT), path.resolve(o.dir)]) for (const go of [() => s.join(NODE_SPEC), () => s.joinAsNew(NODE_SPEC, { votes: 0 })]) { bad = (p) => p === at; const j = await go(); bad = undefined; assert.ok(!j.ok, at); assert.equal(j.advice.code, 'join-failed', j.advice.text); assert.ok(!(j.error instanceof OldStoreError)); }
        { let once = 0; bad = (p) => p === path.join(cwd, MIDNIGHT) && !once++; const j = await s.join(NODE_SPEC); bad = undefined; assert.equal(once > 0, true); assert.ok(!j.ok); assert.equal(j.advice.code, 'join-failed', 'only the first look failed'); }
        const j = await s.join(NODE_SPEC); assert.ok(!j.ok); assert.equal(j.advice.code, 'state-missing', 'and then it goes on'); void top;
      } finally { bad = undefined; await s.close(); }
    });
    await node(async ({ cwd, o }) => { // data is in one place, and the other one cannot be read
      const f = path.join(cwd, MIDNIGHT); await official(f, false).set(PSID, { votes: 9 }); const s = await openNode(o, { backup: 'remind' });
      try { bad = (p) => p === path.join(path.resolve(o.dir), MIDNIGHT); const j = await s.join(NODE_SPEC); assert.ok(!j.ok); assert.ok(j.error instanceof OldStoreError && j.error.sure, j.advice.text); bad = (p) => p === f; const k = await s.join(NODE_SPEC); assert.ok(!k.ok); assert.equal(k.advice.code, 'join-failed'); } finally { bad = undefined; await s.close(); }
    });
    await node(async ({ cwd, o }) => { // a folder that nobody named, where the program was started: it stops nothing
      const f = path.join(cwd, 'share'); mkdirSync(f); const s = await openNode(o, { backup: 'remind' }); try { bad = (p) => p === f; const j = await s.joinAsNew(NODE_SPEC, { votes: 0 }); assert.ok(j.ok, (j as any).advice?.text); } finally { bad = undefined; await s.close(); }
    });
  } finally { fs.readdirSync = real; syncBuiltinESMExports(); }
});

for (const [name, f] of tests) { const t = performance.now(); try { await f(); console.log(`ok ${name} (${Math.round(performance.now() - t)} ms)`); } catch (e) { console.log(`FAIL ${name}`); console.log(e); process.exitCode = 1; } }
console.log(`before: ${tests.length} parts`); process.exit();
