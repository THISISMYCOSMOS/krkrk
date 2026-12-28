// I331: what a version before 0.2.0 left is called that: not "this device holds no data", not "your first time", not "a damaged file". Nothing is written, nothing is sent, the old data stays, and the person
// has a way on. Here the old data is made by hand (names, and a text without its number); the real 0.1.1-rc5 package writes it in test/measure/older.ts.   node test/older.unit.ts [part of a name]
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MemoryLevel } from 'memory-level';
import { Browser } from './aside.fixture.ts';
import { Paper, fresh } from './backup-first.fixture.ts';
import { handed, openNode } from './node.fixture.ts';
import { ADDR, COIN, PSID, PW, memoryWorld } from './start.fixture.ts';
import { chainOf, sent } from './deploy.fixture.ts';
import * as seal from '../src/seal.ts';
import { formOf } from '../src/core/codec.ts';
import { storeId } from '../start/place.ts';
import { StartError } from '../start/index.ts';
import { SAY, NOTE } from '../start/advice.ts';
import { createVault, VaultOlderError } from '../vault/index.ts';
import { isolatedLocks } from '../vault/locks.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const make = (name: string) => new Promise<void>((y, n) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { r.result.createObjectStore('rows').put('old', 'k'); }; r.onsuccess = () => { r.result.close(); y(); }; r.onerror = () => n(r.error); });
const there = async (b: Browser) => (await indexedDB.databases()).map((x) => x.name!).filter((n) => n.includes(b.name)).sort();
const OLD = [(n: string) => `level-js-${n}-call-guard`, (n: string) => `${n}-call-guard-journal`];
/** The same backup, as 0.1.x wrote it: in the box there is no number in front. */
const older = async (text: string, code: string, to = (t: string) => t.slice(4)) => { const f = JSON.parse(text), key = await seal.deriveKey(code, f.salt); return JSON.stringify({ ...f, box: await seal.seal(key, to(await seal.unseal(key, f.box))) }); };

test('browser: the page says it, as often as it is opened, and makes nothing; "OK" once, and the app begins beside it', async () => {
  for (const [i, of] of OLD.entries()) for (const lang of ['ko', 'en'] as const) for (const lists of [true, false]) {
    const b = new Browser(memoryWorld()); b.lang = lang; await make(of(b.name)); const was = await there(b), real = IDBFactory.prototype.databases; if (!lists) (IDBFactory.prototype as any).databases = undefined;
    try {
      let e!: StartError; for (let k = 0; k < 3; k++) { e = await b.refused(); assert.deepEqual([e.advice.kind, e.advice.code, e.advice.text], ['show', 'unreadable', `${SAY.olderStore[lang]} ${NOTE.asideOlder[lang]}`]); }
      if (!lists) IDBFactory.prototype.databases = real; assert.deepEqual(await there(b), was, 'a database was made or taken away'); assert.equal(b.levels.size, 0, 'a store was opened'); if (!lists) (IDBFactory.prototype as any).databases = undefined;
      await e.setAside!(); const s = await b.start(); await b.ready(s); assert.ok((await (await fresh(s)).vote(1n)).ok); await s.close(); const again = await b.start(); await again.close();
    } finally { IDBFactory.prototype.databases = real; }
    assert.ok((await there(b)).includes(of(b.name)), `the old data (${i})`); assert.equal(sent(b.io).length, 1);
  }
});
test('browser: nobody is asked where there is nothing of an older version, where this version has data already, or for another app', async () => {
  const a = new Browser(memoryWorld()); await (await a.start()).close();
  const b = new Browser(memoryWorld()); await (await b.start()).close(); for (const of of OLD) await make(of(b.name)); await (await b.start()).close();
  const c = new Browser(memoryWorld()); for (const of of OLD) { await make(of(`${c.name}-more`)); await make(of(`my-${c.name}`)); } await (await c.start()).close();
});
test('browser: "OK" is one account\'s: the next one is asked as well', async () => {
  const b = new Browser(memoryWorld()); await make(OLD[0](b.name)); await (await b.refused()).setAside!(); b.coin = 'b1'.repeat(32); const e = await b.refused(); assert.equal(e.advice.code, 'unreadable'); await e.setAside!(); await (await b.start()).close(); b.coin = COIN; await (await b.start()).close();
});
test('a backup: the file, the app\'s store and the folder say that an older version made it, and it stays as it is; one of a later version, and a file that is none, say what they did', async () => {
  const one = new Browser(memoryWorld()), s = await one.start(), code = await one.ready(s); assert.ok((await (await fresh(s)).vote(1n)).ok); const f = await s.makeBackup(); assert.ok(f.ok); const good = await f.file.text(); await s.close();
  const old = await older(good, code), b = new Browser(one.io), t = await b.start(), said = (r: any) => { assert.equal(r.ok, false); return [r.advice.kind, r.advice.code, r.advice.text]; }, OLDER = ['show', 'backup-unreadable', SAY.olderFile.en];
  assert.deepEqual(said(await t.restoreBackup(old, code)), OLDER); assert.equal(said(await t.restoreBackup(await older(good, code, (x) => x.replace('cg2:', 'cg3:')), code))[1], 'app-outdated'); assert.notDeepEqual(said(await t.restoreBackup(await older(good, code, () => 'hello'), code)), OLDER);
  const id = await storeId(b.name, 'undeployed', code); b.shelf.data.set(id, { text: old, version: 'v0' }); assert.deepEqual(said(await t.restoreBackup(null, code)), OLDER); assert.deepEqual(b.shelf.data.get(id), { text: old, version: 'v0' }); await t.close();
});
test('a folder of backups: found by the names 0.1.x gave them, never written over; one that another code opens is not said to be older', async () => {
  const one = new Browser(memoryWorld()), s = await one.start(), code = await one.ready(s); assert.ok((await (await fresh(s)).vote(1n)).ok); const f = await s.makeBackup(); assert.ok(f.ok); const old = await older(await f.file.text(), code), label = /-([0-9A-Z]{4})-/.exec(f.file.name)![1]; await s.close();
  for (const [name, mine] of [[(n: string) => `${n}-${label}-2026-12-01.cgbackup`, true], [(n: string) => `${n}-auto-${label}-2026-12-01.cgbackup`, true], [(n: string) => `${n}-auto-2026-12-01.cgbackup`, true], [(n: string) => `${n}-auto-2026-12-01.cgbackup`, false]] as [(n: string) => string, boolean][]) {
    const b = new Browser(one.io), paper = new Paper(), n = name(b.name), text = mine ? old : await older(await f.file.text(), code).then(async (t) => { const x = JSON.parse(t), k = await seal.deriveKey('another code', x.salt); return JSON.stringify({ ...x, box: await seal.seal(k, '{}') }); }); paper.files.set(n, text);
    const t = await b.start({ backupStore: undefined }, { autoFile: paper.file() }), r: any = await t.restoreBackup(null, code); assert.equal(r.ok, false); assert.equal(r.advice.text === SAY.olderFile.en, mine, r.advice.text); assert.deepEqual([...paper.files], [[n, text]]); await t.close();
  }
});
test('Node: the folder in dir, one below it, and where the program was started; with the folder in the sentence; nothing is made; setAside(), and it begins', async () => {
  for (const at of ['dir', 'below', 'cwd', 'elsewhere', 'no store'] as const) {
    const top = mkdtempSync(path.join(tmpdir(), 'cg-older-')), cwd = process.cwd(), dir = path.join(top, 'data'), was = path.join(at === 'cwd' ? path.join(top, 'cwd') : at === 'below' ? path.join(dir, 'level') : at === 'elsewhere' ? path.join(top, 'other') : dir, 'node-dapp-call-guard'), o = { world: path.join(top, 'world'), dir };
    for (const d of [was, o.world, path.join(top, 'cwd')]) mkdirSync(d, { recursive: true }); if (at !== 'no store') writeFileSync(path.join(was, 'CURRENT'), 'MANIFEST-000001\n'); process.chdir(path.join(top, 'cwd'));
    try {
      if (at === 'elsewhere' || at === 'no store') { await (await openNode(o, { backup: 'remind' })).close(); continue; }
      const files = () => readdirSync(top, { recursive: true }).filter((x) => !String(x).startsWith('world')).sort(), before = files(); let e: any;
      for (let k = 0; k < 2; k++) { e = await openNode(o, { backup: 'remind' }).then((s) => { s.stop(); return null; }, (x) => x); assert.ok(e instanceof StartError, `${at}: it started`); assert.deepEqual([e.advice.kind, e.advice.code], ['show', 'unreadable']); assert.match(e.advice.text, /older version[^]*cannot read it/); assert.ok(e.advice.text.endsWith(was), e.advice.text); }
      assert.deepEqual(files(), before, 'something was made'); assert.equal(handed(o.world).length, 0); await e.setAside(); await (await openNode(o, { backup: 'remind' })).close(); await (await openNode(o, { backup: 'remind' })).close(); assert.ok(existsSync(path.join(was, 'CURRENT')));
    } finally { process.chdir(cwd); rmSync(top, { recursive: true, force: true }); }
  }
});
test('the pieces: a store with the header of 0.1.x is not opened, and not one row changes; ours is', async () => {
  const io = memoryWorld(), level = new MemoryLevel<string, string>(), { levelPrivateStateProvider } = await import('@midnightntwrk/midnight-js-level-private-state-provider') as any;
  const opts = { name: 'piece', accountId: COIN, password: () => PW, networkId: 'undeployed', chain: chainOf(io), locks: isolatedLocks(), signingKeys: 'include', levelFactory: () => level } as any, rows = async () => { if (level.status !== 'open') await level.open(); return JSON.stringify(await level.iterator().all()); };
  const v = await createVault(opts); await v.create(ADDR as any, PSID as any, { votes: 1 }); assert.deepEqual(await (await createVault(opts)).forContract(ADDR as any).get(PSID as any), { votes: 1 });
  const own = levelPrivateStateProvider({ midnightDbName: 'piece-call-guard', privateStoragePasswordProvider: () => PW, accountId: v.scope, levelFactory: () => level }).forContract('0'.repeat(64)), h = await own.get('cg~vault'); assert.equal(h.form, 'cg2'); delete h.form; await own.set('cg~vault', h);
  const was = await rows(); await assert.rejects(createVault(opts).then((x) => x.create(ADDR as any, 'two' as any, { votes: 2 })), VaultOlderError); assert.equal(await rows(), was);
});
test('which version wrote a text', async () => { assert.deepEqual(['cg2:{}', 'cg3:{}', 'cg1:{}', 'cg10:1', '{"a":1}', '["x"]', '"x"', 'hello', ''].map(formOf), ['ours', 'newer', 'older', 'newer', 'older', 'older', 'older', undefined, undefined]); });

for (const [name, f] of tests) { const t = performance.now(); try { await f(); console.log(`ok I331 ${name} (${Math.round(performance.now() - t)} ms)`); } catch (e) { console.log(`FAIL ${name}`); console.log(e); process.exitCode = 1; } }
console.log(`older: ${tests.length} parts`); process.exit();
