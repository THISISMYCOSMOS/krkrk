// I245, StartError.setAside(): the three starts that this device can never get past by itself (another key, a damaged record, a network made anew under the same name) have a
// way on. The browser's own stores (fake-indexeddb; the official store as one database per name, as it is there), then the folders of Node.    node test/aside.unit.ts [part]
import './virtual-level.ts';
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { startCallGuard, StartError, type JoinSpec, type StartSession } from '../start/index.ts';
import { SAY, NOTE, textOf } from '../start/advice.ts';
import { block, chainOf, sdkOf } from './deploy.fixture.ts';
import { ADDR, fakeFind, fakeProviders, edit, memoryWorld } from './start.fixture.ts';
import { MARK, SPEC, fresh, join, state } from './backup-first.fixture.ts';
import { CODE, dirWorld, openNode } from './node.fixture.ts';

import { Browser, NEW, forget, other, press, used } from './aside.fixture.ts';

const only = process.argv[2]; let passed = 0; const ok = (m: string) => { passed++; console.log(`ok ${m}`); };
const part = async (n: string, f: () => Promise<void>) => { if (!only || only === n) await f(); };
await part('key', async () => {
  for (const lang of ['ko', 'en'] as const) {
    const io = memoryWorld(), b = new Browser(io); b.lang = lang; const { code, now } = await used(b);
    await forget(`call-guard-vault-secret:${b.name}-call-guard@undeployed`); // the browser cleared it
    const was = await press(b, SAY.keyGone[lang], NOTE.aside[lang], 'device-secret-changed');
    const s = await b.start(); assert.deepEqual(s.recovered, []); const j = await s.join(SPEC); assert.ok(!j.ok && j.advice.code === 'state-missing', 'empty');
    const r = await s.restoreBackup(null, code); assert.ok(r.ok, r.advice.text); const c = await join(s); assert.deepEqual(await state(s), now); assert.ok((await c.vote(2n)).ok); assert.equal((await state(s)).votes, 2); s.stop();
    const t = await b.start(); await join(t); assert.equal((await state(t)).votes, 2, 'and the next page finds the new set'); t.stop(); assert.equal(await b.dump(), was, 'the old set is as it was');
  }
  ok('the key is gone: said each time, begins afresh only on "OK", the backup brings everything back, and the old databases stay byte for byte');
});

/** One record of ours is no longer readable, in the store and in its second copy (as: under another record's name, for one this device has not written). */
async function damage(b: Browser, which: string, as = which): Promise<number> {
  const l = b.levels.get(`${b.name}-call-guard@undeployed`)!; if (l.status !== 'open') await l.open(); let n = 0, bad = (v: string) => `${v.slice(0, 60)}${v[60] === 'A' ? 'B' : 'A'}${v.slice(61)}`;
  for (const [k, v] of await l.iterator().all()) if (k.includes(`r~${which}`) || k.includes(which)) { await l.put(k.replace(which, as), bad(v)); n++; }
  for (const { name } of await indexedDB.databases()) if (name === `${b.name}-call-guard@undeployed-copies`) {
    const db: IDBDatabase = await new Promise((y, no) => { const r = indexedDB.open(name!); r.onsuccess = () => y(r.result); r.onerror = () => no(r.error); }), t = db.transaction([...db.objectStoreNames], 'readwrite');
    for (const st of t.objectStoreNames) { const o = t.objectStore(st), ks: IDBValidKey[] = await new Promise((y) => { const r = o.getAllKeys(); r.onsuccess = () => y(r.result); }); for (const k of ks) if (String(k).includes(which) || as !== which) { const q = o.get(k); q.onsuccess = () => { if (String(k).includes(which)) o.delete(k); }; } }
    await new Promise((y) => { t.oncomplete = y; }); db.close();
  }
  return n;
}
await part('notes', async () => { // I266: only bookkeeping: the intact data is not put aside for it
  for (const which of ['backup', 'news', 'adopted', 'going', 'fresh']) for (const store of [true, false]) {
    const io = memoryWorld(), b = new Browser(io), O = store ? {} : { backupStore: undefined as any }, files: string[] = [], up = async (s: StartSession) => { const r = await s.setUpBackup(store ? { with: 'store' } : { saveFile: async (f: File) => { files.push(await f.text()); } } as any); assert.ok(r.ok, r.advice.text); if (r.ok && !r.confirmed) await s.confirmCode(r.code.split('-')[s.codeQuestion()! - 1] ?? r.code); return r; };
    const s = await b.start(O); await up(s); const c = await fresh(s); if (!store) await up(s); assert.ok((await c.vote('v1')).ok); assert.ok((await c.vote('v2')).ok); const mine = await state(s); await s.close(); if (which !== 'backup' && which !== 'fresh') { const t = await b.start(O); await (t.vault as any).record?.(which, () => ({ v: 1, of: {}, gone: [] })); await t.close(); }
    const n = await damage(b, which); assert.ok(n > 0 || !['backup', 'fresh'].includes(which), `${which}: there is no such record`);
    const t = await b.start(O).catch((e) => { throw new Error(`${which}: the start is refused: ${e.advice?.text ?? e}`); }), c2 = await join(t); assert.deepEqual(await state(t), mine, `${which}: the data is here`); assert.equal(Object.keys(io.read().landed).length, 2);
    if (which === 'backup') { const no = await c2.vote('v3'); assert.ok(!no.ok); assert.equal(no.advice.code, 'backup-first', 'the person is asked for a backup first'); await up(t); if (!store) await up(t); } const v = await c2.vote('v3'); assert.ok(v.ok, `${which} ${store}: ${v.advice?.text}`); assert.equal((await state(t)).votes, 3); await t.close();
    const u = await b.start(O); await join(u); assert.equal((await state(u)).votes, 3); u.stop();
  }
  ok('I266: a damaged record of the backup, of news, of what was moved here, of a first state: the app starts with the data it has, and asks for a backup when that was the one');
});

await part('damaged', async () => {
  const io = memoryWorld(), b = new Browser(io), { code, now } = await used(b);
  await damage(b, 'backup', 'steps'); // (a record that is no bookkeeping: which steps went)
  await press(b, SAY.recordGone.en, `${NOTE.aside.en} ${NOTE.asideOld.en}`, 'unreadable');
  const s = await b.start(), r = await s.restoreBackup(null, code); assert.ok(r.ok, r.advice.text); const c = await join(s); assert.deepEqual(await state(s), now); assert.ok((await c.vote(2n)).ok); s.stop();
  ok('a damaged record: the same way on');
});

await part('reset', async () => {
  const io = memoryWorld(), b = new Browser(io), { code, now } = await used(b), sent = Object.keys(io.read().landed).length;
  other(io, NEW); const was = await press(b, SAY.networkReset.en, NOTE.asideReset.en, 'store-other-network');
  const s = await b.start(); assert.deepEqual(s.recovered, []); assert.equal(Object.keys(io.read().landed).length, sent);
  // the backup's place holds a backup of the network before: not brought here, not written over
  const old = b.shelf.text, no = await s.restoreBackup(null, code); assert.deepEqual([no.ok, no.advice.code], [false, 'backup-other-network'], no.advice.text);
  await b.ready(s); const c = await fresh(s), v = await c.vote(5n); assert.ok(v.ok, v.advice?.text); const fresher = await state(s); assert.equal(fresher.votes, 1); s.stop(); assert.ok([...b.shelf.data.values()].some((x) => x.text === old), 'the backup of the network before is still there');
  const t = await b.start(); await join(t); assert.deepEqual(await state(t), fresher); t.stop(); assert.equal(await b.dump(), was);
  // the network of before is the one the app is on again (the indexer was the wrong one): back, not a third beginning
  other(io); await press(b, SAY.asideBack.en, NOTE.asideBack.en, 'store-other-network'); const u = await b.start(); await join(u); assert.deepEqual(await state(u), now); assert.equal(await b.dump(), was); u.stop();
  other(io, NEW); const e = await b.refused(); assert.equal(e.advice.text, `${SAY.asideBack.en} ${NOTE.asideBack.en}`); await e.setAside!(); const w = await b.start(); await join(w); assert.deepEqual(await state(w), fresher); w.stop();
  // a third network: a third set
  other(io, 'ee'.repeat(32)); const f = await b.refused(); assert.equal(f.advice.text, `${SAY.networkReset.en} ${NOTE.asideReset.en}`); await f.setAside!(); await f.setAside!(); const x = await b.start(); assert.equal((await x.join(SPEC)).ok, false); x.stop(); other(io, NEW); await (await b.refused()).setAside!(); const y = await b.start(); await join(y); assert.deepEqual(await state(y), fresher); y.stop();
  ok('a network made anew: afresh on "OK"; back to the data of a network the app is on again; the backup of the network before is neither taken nor written over');
});

await part('open page', async () => {
  const io = memoryWorld(), b = new Browser(io), s = await b.start(); await b.ready(s); const c = await fresh(s); assert.ok((await c.vote(1n)).ok); const n = Object.keys(io.read().landed).length;
  other(io, NEW); const r = await c.vote(2n); assert.deepEqual([r.ok, r.status, r.advice.code, r.advice.text, r.sendAgain], [false, 'not-sent', 'store-other-network', SAY.networkMoved.en, false]); assert.equal(Object.keys(io.read().landed).length, n); s.stop(); other(io);
  // an app on another network is another matter: stores of its own (I281), and no data is put aside for it
  b.networkId = 'preview'; const p = await b.start(), j = await p.join(SPEC); assert.ok(!j.ok); if (!j.ok) assert.equal(j.advice.text, textOf('state-missing', 'en')); p.stop(); b.networkId = 'undeployed'; const q = await b.start(); await join(q); q.stop();
  // nobody can be asked: no start is refused for that, and nothing is offered
  edit(io, (w) => { w.offline = true; }); const o = await b.start(); o.stop(); edit(io, (w) => { w.offline = false; });
  ok('a page that is open while the network is made anew says so and sends nothing; an app on another network, and no network at all, are no reason to begin afresh');
});

await part('accounts', async () => {
  const io = memoryWorld(), b = new Browser(io); await used(b); other(io, NEW); await (await b.refused()).setAside!(); const one = await b.start(); await b.ready(one); await fresh(one); one.stop();
  const e = b.coin; b.coin = 'c7'.repeat(32); other(io); const s = await b.start(); await b.ready(s); const c = await fresh(s, { ...SPEC, contractAddress: ADDR }); assert.ok((await c.vote(1n)).ok); s.stop(); // the other account begins, on the first set, whose network it is
  other(io, NEW); const f = await b.refused(); assert.equal(f.advice.text, `${SAY.networkReset.en} ${NOTE.asideReset.en}`, 'each account decides for itself'); b.coin = e; const u = await b.start(); await join(u); u.stop();
  ok('two accounts: "OK" of one changes nothing for the other');
});

await part('own stores', async () => { // an app that gives its own journal and no `aside` puts its own stores together: the sentence, and nothing this could do
  const io = memoryWorld(), b = new Browser(io); await used(b); other(io, NEW); const { MemoryJournalStore } = await import('../src/browser.ts');
  const e = await startCallGuard({ providers: fakeProviders(io), name: b.name, indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'en', backup: 'remind' }, { journal: new MemoryJournalStore(), locks: b.locks, levelFactory: (n) => b.levels.get(n)!, chain: chainOf(io), sdk: sdkOf(io, {}), find: fakeFind() }).then(() => null, (x) => x);
  assert.ok(e instanceof StartError); assert.deepEqual([e.advice.code, e.advice.text, e.setAside], ['store-other-network', `${SAY.networkReset.en} ${NOTE.asideTeam.en}`, undefined]); ok('stores that the app made itself: said, and nothing offered');
});

await part('entry', async () => { // one entry of the journal is damaged: it is in the way of its private state for good, and the backup has that request
  const io = memoryWorld(), b = new Browser(io), s0 = await b.start(), code = await b.ready(s0), c0 = await fresh(s0); assert.ok((await c0.vote(1n)).ok);
  edit(io, (w) => { w.landOnSubmit = false; }); const r0 = await c0.vote(2n); assert.equal(r0.status, 'waiting'); s0.stop(); await new Promise((r) => { setTimeout(r, 50); });
  const db: IDBDatabase = await new Promise((y, n) => { const r = indexedDB.open(`${b.name}-call-guard@undeployed-journal`); r.onsuccess = () => y(r.result); r.onerror = () => n(r.error); }); let hit = 0;
  for (const t of db.objectStoreNames) { const st = db.transaction(t, 'readwrite').objectStore(t), keys: IDBValidKey[] = await new Promise((y) => { const q = st.getAllKeys(); q.onsuccess = () => y(q.result); }); for (const k of keys) { const v: any = await new Promise((y) => { const q = st.get(k); q.onsuccess = () => y(q.result); }); if (typeof v === 'string' && v.length > 300) { await new Promise((y) => { const q = st.put(`${v.slice(0, 80)}${v[80] === 'A' ? 'B' : 'A'}${v.slice(81)}`, ...(st.keyPath ? [] : [k])); q.onsuccess = y; }); hit++; } } }
  db.close(); assert.ok(hit > 0);
  const s = await b.start(), row = s.recovered.find((x) => x.outcome === 'unreadable')!; assert.ok(row, JSON.stringify(s.recovered.map((x) => x.outcome))); assert.equal(row.advice.text, SAY.entryGone.en); assert.equal(typeof row.acknowledge, 'function');
  const c = await join(s), r = await c.vote(3n); assert.deepEqual([r.ok, r.status, r.advice.text, typeof r.acknowledge], [false, 'needs-person', SAY.entryGone.en, 'function']); await r.acknowledge!(); s.stop();
  const t = await b.start(), back = await t.restoreBackup(null, code); assert.ok(back.ok, back.advice.text); block(io); await t.recover(); const d = await join(t); assert.equal((await state(t)).votes, 2, 'the request that nobody could read any more came with the backup, and is saved'); edit(io, (w) => { w.landOnSubmit = true; }); assert.ok((await d.vote(3n)).ok); assert.equal(Object.keys(io.read().landed).length, 3); t.stop();
  ok('one damaged entry: said with a way on, and the backup brings that very request');
});

await part('node', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'cg-aside-')); process.on('exit', () => rmSync(root, { recursive: true, force: true })); process.removeAllListeners('warning'); let n = 0;
  const machine = () => { const at = path.join(root, `m${++n}`), world = path.join(at, 'world'), dir = path.join(at, 'data'); return { world, dir, backupDir: path.join(at, 'backup'), io: dirWorld(world), open: (opts: any = {}) => openNode({ world, dir }, { recoveryCode: CODE, backupDir: path.join(at, 'backup'), ...opts }), tree: () => (readdirSync(path.join(dir, 'node-dapp-call-guard@undeployed'), { recursive: true }) as string[]).filter((f) => !/locks|LOG|LOCK/.test(f)).sort().filter((f) => statSync(path.join(dir, 'node-dapp-call-guard@undeployed', f)).isFile()).map((f) => [f, readFileSync(path.join(dir, 'node-dapp-call-guard@undeployed', f), 'base64')]) }; };
  const no = async (m: ReturnType<typeof machine>, opts: any = {}): Promise<StartError> => { const e = await m.open(opts).then(async (s: StartSession) => { await s.close(); return null; }, (x: unknown) => x); assert.ok(e instanceof StartError, String(e)); return e; };
  { // the password is lost
    const m = machine(), s = await m.open(), c = await fresh(s); assert.ok((await c.vote(1n)).ok); const now = await state(s); await s.close(); const was = m.tree();
    const NEXT = { password: 'Another-Long-Password-2026' }; let e = await no(m, NEXT); e = await no(m, NEXT); assert.equal(e.advice.code, 'device-secret-changed'); assert.match(e.advice.text, /^This folder is locked with another password\. Give the one it was started with\..* setAside\(\) /); assert.deepEqual(m.tree(), was);
    const back = await m.open(); await back.close(); await e.setAside!(); const t = await m.open(NEXT); await join(t); assert.deepEqual(await state(t), now, 'from the backup, by itself: the same recoveryCode'); assert.ok((await (await join(t)).vote(2n)).ok); await t.close();
    const u = await m.open(NEXT); await join(u); assert.equal((await state(u)).votes, 2); await u.close(); assert.ok(readdirSync(m.dir).includes('node-dapp-call-guard@undeployed') && readdirSync(m.dir).includes('node-dapp-call-guard@undeployed@1'));
    const f = path.join(m.dir, 'node-dapp-call-guard@undeployed-aside.json'); writeFileSync(f, '{"v":1'); await assert.rejects(m.open(NEXT), /node-dapp-call-guard@undeployed-aside\.json cannot be read/);
  }
  { // the network was made anew
    const m = machine(), s = await m.open(), c = await fresh(s); assert.ok((await c.vote(1n)).ok); const now = await state(s); await s.close(); const gen = (g?: string) => ({ chain: undefined, g }); void gen;
    const on = (g: string | undefined) => async (opts: any = {}) => { const io = dirWorld(m.world), chain = chainOf(io); return openNode({ world: m.world, dir: m.dir, env: { chain: g ? { ...chain, genesis: async () => g, observe: async (ids: string[]) => ({ ...(await chain.observe(ids)), network: g }) } as any : chain } }, { recoveryCode: CODE, backupDir: m.backupDir, ...opts }); };
    const e = await on(NEW)().then(() => null, (x) => x); assert.ok(e instanceof StartError, String(e)); assert.equal(e.advice.code, 'store-other-network'); assert.match(e.advice.text, /First check indexerUri/); assert.doesNotMatch(e.advice.text, /press/); await e.setAside!();
    const t = await on(NEW)(), d = await fresh(t), v = await d.vote(7n); assert.ok(v.ok, `${v.advice?.code} ${v.advice?.text}`); await t.close(); const w = await on(NEW)(); await join(w); assert.equal((await state(w)).votes, 1); await w.close();
    const x = await on(undefined)().then(() => null, (y) => y); assert.match(x.advice.text, /To go back to it call setAside/); await x.setAside(); const y = await on(undefined)(); await join(y); assert.deepEqual(await state(y), now); await y.close();
  }
  ok('Node: the same over folders; a lost password and the same recoveryCode go on from the backup, a damaged marker is not guessed at');
});
void block; void MARK; void (null as unknown as JoinSpec);
console.log(`aside unit: ${passed} ok`);
