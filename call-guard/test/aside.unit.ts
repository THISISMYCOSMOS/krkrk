// I245, StartError.setAside(): the three starts that this device can never get past by itself (another key, a damaged record, a network made anew under the same name) have a
// way on. The browser's own stores (fake-indexeddb; the official store as one database per name, as it is there), then the folders of Node.    node test/aside.unit.ts [part]
import './fast-kdf.ts';
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MemoryLevel } from 'memory-level';
import { startCallGuard, StartError, type JoinSpec, type StartOptions, type StartSession } from '../start/index.ts';
import { SAY, NOTE, textOf } from '../start/advice.ts';
import { isolatedLocks } from '../vault/locks.ts';
import { block, buildDeploy, chainOf, sdkOf, pageLiveness } from './deploy.fixture.ts';
import { ADDR, COIN, fakeFind, fakeProviders, edit, memoryWorld, type Hooks, type WorldIo } from './start.fixture.ts';
import { MARK, SPEC, Shelf, fresh, join, state } from './backup-first.fixture.ts';
import { CODE, dirWorld, openNode } from './node.fixture.ts';

const only = process.argv[2]; let passed = 0; const ok = (m: string) => { passed++; console.log(`ok ${m}`); };
const part = async (n: string, f: () => Promise<void>) => { if (!only || only === n) await f(); };
const NEW = 'cd'.repeat(32), other = (io: WorldIo, g?: string) => edit(io, (w) => { if (g) w.genesis = g; else delete w.genesis; });

/** A browser: its databases (all of them of one name of an app), its locks, and an app whose store of backups is `shelf`. */
let apps = 0;
class Browser {
  name = `aside-${++apps}`; io: WorldIo; shelf = new Shelf(); levels = new Map<string, MemoryLevel<string, string>>(); locks = isolatedLocks(); hooks: Hooks = {}; coin = COIN; networkId = 'undeployed'; lang: 'ko' | 'en' = 'en'; codes: string[] = [];
  constructor(io: WorldIo) { this.io = io; }
  async start(opts: Partial<StartOptions> = {}): Promise<StartSession> {
    const providers = fakeProviders(this.io, this.hooks, { networkId: this.networkId }); providers.walletProvider.getCoinPublicKey = () => this.coin;
    return startCallGuard({ providers, name: this.name, indexerUri: 'http://indexer.test/api/v4/graphql', lang: this.lang, onBackupNeeded: () => {}, backupStore: this.shelf.for(), ...opts }, {
      locks: this.locks, liveness: pageLiveness(this.locks), levelFactory: (n) => { let l = this.levels.get(n); if (!l) this.levels.set(n, l = new MemoryLevel<string, string>()); return l; },
      chain: chainOf(this.io), sdk: sdkOf(this.io, this.hooks), find: fakeFind(), buildDeploy: buildDeploy(this.io, []), timing: { waitMs: 500, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5, retryMs: 40, tidyMs: 10 },
    });
  }
  async refused(opts: Partial<StartOptions> = {}): Promise<StartError> { const e = await this.start(opts).then((s) => { s.stop(); return null; }, (x) => x); assert.ok(e instanceof StartError, `started, or another error: ${String(e)}`); return e; }
  async ready(s: StartSession): Promise<string> { const b = await s.setUpBackup(); assert.ok(b.ok, b.advice.text); if (!b.ok) throw 0; if (!b.confirmed) { const c = await s.confirmCode(b.code.split('-')[s.codeQuestion().group - 1]); assert.ok(c.ok, c.advice.text); } this.codes.push(b.code); return b.code; }
  /** Everything in every database of the set that was used first (the device secret apart: a new one is drawn where it is gone), as text. */
  async dump(): Promise<string> {
    const out: unknown[] = []; for (const [n, l] of [...this.levels].sort()) if (!/-call-guard-\d/.test(n)) { if (l.status !== 'open') await l.open(); out.push(n, await l.iterator().all()); }
    for (const { name } of (await indexedDB.databases()).sort((a, b) => (a.name! < b.name! ? -1 : 1))) if (name!.includes(this.name) && !/-call-guard-(\d|aside)|^call-guard-vault-secret/.test(name!)) {
      const db: IDBDatabase = await new Promise((y, n) => { const r = indexedDB.open(name!); r.onsuccess = () => y(r.result); r.onerror = () => n(r.error); });
      for (const t of db.objectStoreNames) { const s = db.transaction(t).objectStore(t); for (const q of [s.getAllKeys(), s.getAll()]) out.push(name, t, await new Promise((y, n) => { q.onsuccess = () => y(q.result); q.onerror = () => n(q.error); })); } db.close();
    }
    return JSON.stringify(out, (_k, v) => (v instanceof Uint8Array || v instanceof ArrayBuffer ? Buffer.from(v as Uint8Array).toString('base64') : v instanceof CryptoKey ? 'key' : v));
  }
}
const used = async (b: Browser) => { const s = await b.start(), code = await b.ready(s), c = await fresh(s); assert.ok((await c.vote(1n)).ok); const now = await state(s); assert.equal(now.votes, 1); await s.close(); return { code, now }; };
const forget = (name: string) => new Promise<void>((y, n) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = () => y(); r.onerror = () => n(r.error); });
/** Refused for ever: as often as the page is opened, with nothing changed; then "OK". */
const press = async (b: Browser, facts: string, how: string, code: string) => {
  const was = await b.dump(), text = `${facts} ${how}`; let e!: StartError; for (let i = 0; i < 3; i++) { e = await b.refused(); assert.equal(e.advice.text, text); assert.equal(e.advice.code, code); assert.equal(e.advice.kind, 'show'); assert.equal(typeof e.setAside, 'function'); }
  { const is = await b.dump(); if (is !== was) { const [p, q] = [JSON.parse(was), JSON.parse(is)]; for (let i = 0; i < p.length; i++) if (JSON.stringify(p[i]) !== JSON.stringify(q[i])) assert.deepEqual(q[i], p[i], `changed by starting: ${p[i - 2]} ${p[i - 1]}`); } assert.equal(is.length, was.length); }
  let loads = 0; (globalThis as any).location = { reload: () => { loads++; } }; try { await e.setAside!(); } finally { delete (globalThis as any).location; } assert.equal(loads, 1, 'the page begins again');
  return was;
};

await part('key', async () => {
  for (const lang of ['ko', 'en'] as const) {
    const io = memoryWorld(), b = new Browser(io); b.lang = lang; const { code, now } = await used(b);
    await forget(`call-guard-vault-secret:${b.name}-call-guard`); // the browser cleared it
    const was = await press(b, SAY.keyGone[lang], NOTE.aside[lang], 'device-secret-changed');
    const s = await b.start(); assert.deepEqual(s.recovered, []); const j = await s.join(SPEC); assert.ok(!j.ok && j.advice.code === 'state-missing', 'empty');
    const r = await s.restoreBackup(null, code); assert.ok(r.ok, r.advice.text); const c = await join(s); assert.deepEqual(await state(s), now); assert.ok((await c.vote(2n)).ok); assert.equal((await state(s)).votes, 2); s.stop();
    const t = await b.start(); await join(t); assert.equal((await state(t)).votes, 2, 'and the next page finds the new set'); t.stop(); assert.equal(await b.dump(), was, 'the old set is as it was');
  }
  ok('the key is gone: said each time, begins afresh only on "OK", the backup brings everything back, and the old databases stay byte for byte');
});

await part('damaged', async () => {
  const io = memoryWorld(), b = new Browser(io), { code, now } = await used(b);
  // one record of ours is no longer readable, in the store and in its copy
  { const l = b.levels.get(`${b.name}-call-guard`)!; if (l.status !== 'open') await l.open(); let n = 0; for await (const [k, v] of l.iterator()) if (k.includes('backup')) { await l.put(k, `${v.slice(0, 60)}${v[60] === 'A' ? 'B' : 'A'}${v.slice(61)}`); n++; } assert.ok(n > 0); }
  await press(b, SAY.recordGone.en, NOTE.aside.en, 'unreadable');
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
  // a wallet on another network is another matter: it can be switched back, and no data is put aside for it
  b.networkId = 'preview'; const p = await b.start(), j = await p.join(SPEC); assert.ok(!j.ok); if (!j.ok) assert.equal(j.advice.text, textOf('store-other-network', 'en')); p.stop(); b.networkId = 'undeployed'; const q = await b.start(); await join(q); q.stop();
  // nobody can be asked: no start is refused for that, and nothing is offered
  edit(io, (w) => { w.offline = true; }); const o = await b.start(); o.stop(); edit(io, (w) => { w.offline = false; });
  ok('a page that is open while the network is made anew says so and sends nothing; a wallet on another network, and no network at all, are no reason to begin afresh');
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
  const db: IDBDatabase = await new Promise((y, n) => { const r = indexedDB.open(`${b.name}-call-guard-journal`); r.onsuccess = () => y(r.result); r.onerror = () => n(r.error); }); let hit = 0;
  for (const t of db.objectStoreNames) { const st = db.transaction(t, 'readwrite').objectStore(t), keys: IDBValidKey[] = await new Promise((y) => { const q = st.getAllKeys(); q.onsuccess = () => y(q.result); }); for (const k of keys) { const v: any = await new Promise((y) => { const q = st.get(k); q.onsuccess = () => y(q.result); }); if (typeof v === 'string' && v.length > 300) { await new Promise((y) => { const q = st.put(`${v.slice(0, 80)}${v[80] === 'A' ? 'B' : 'A'}${v.slice(81)}`, ...(st.keyPath ? [] : [k])); q.onsuccess = y; }); hit++; } } }
  db.close(); assert.ok(hit > 0);
  const s = await b.start(), row = s.recovered.find((x) => x.outcome === 'unreadable')!; assert.ok(row, JSON.stringify(s.recovered.map((x) => x.outcome))); assert.equal(row.advice.text, SAY.entryGone.en); assert.equal(typeof row.acknowledge, 'function');
  const c = await join(s), r = await c.vote(3n); assert.deepEqual([r.ok, r.status, r.advice.text, typeof r.acknowledge], [false, 'needs-person', SAY.entryGone.en, 'function']); await r.acknowledge!(); s.stop();
  const t = await b.start(), back = await t.restoreBackup(null, code); assert.ok(back.ok, back.advice.text); block(io); await t.recover(); const d = await join(t); assert.equal((await state(t)).votes, 2, 'the request that nobody could read any more came with the backup, and is saved'); edit(io, (w) => { w.landOnSubmit = true; }); assert.ok((await d.vote(3n)).ok); assert.equal(Object.keys(io.read().landed).length, 3); t.stop();
  ok('one damaged entry: said with a way on, and the backup brings that very request');
});

await part('node', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'cg-aside-')); process.on('exit', () => rmSync(root, { recursive: true, force: true })); process.removeAllListeners('warning'); let n = 0;
  const machine = () => { const at = path.join(root, `m${++n}`), world = path.join(at, 'world'), dir = path.join(at, 'data'); return { world, dir, backupDir: path.join(at, 'backup'), io: dirWorld(world), open: (opts: any = {}) => openNode({ world, dir }, { recoveryCode: CODE, backupDir: path.join(at, 'backup'), ...opts }), tree: () => (readdirSync(path.join(dir, 'node-dapp-call-guard'), { recursive: true }) as string[]).filter((f) => !/locks|LOG|LOCK/.test(f)).sort().filter((f) => statSync(path.join(dir, 'node-dapp-call-guard', f)).isFile()).map((f) => [f, readFileSync(path.join(dir, 'node-dapp-call-guard', f), 'base64')]) }; };
  const no = async (m: ReturnType<typeof machine>, opts: any = {}): Promise<StartError> => { const e = await m.open(opts).then(async (s: StartSession) => { await s.close(); return null; }, (x: unknown) => x); assert.ok(e instanceof StartError, String(e)); return e; };
  { // the password is lost
    const m = machine(), s = await m.open(), c = await fresh(s); assert.ok((await c.vote(1n)).ok); const now = await state(s); await s.close(); const was = m.tree();
    const NEXT = { password: 'Another-Long-Password-2026' }; let e = await no(m, NEXT); e = await no(m, NEXT); assert.equal(e.advice.code, 'device-secret-changed'); assert.match(e.advice.text, /^This folder is locked with another password\. Give the one it was started with\..* setAside\(\) /); assert.deepEqual(m.tree(), was);
    const back = await m.open(); await back.close(); await e.setAside!(); const t = await m.open(NEXT); await join(t); assert.deepEqual(await state(t), now, 'from the backup, by itself: the same recoveryCode'); assert.ok((await (await join(t)).vote(2n)).ok); await t.close();
    const u = await m.open(NEXT); await join(u); assert.equal((await state(u)).votes, 2); await u.close(); assert.ok(readdirSync(m.dir).includes('node-dapp-call-guard') && readdirSync(m.dir).includes('node-dapp-call-guard-1'));
    const f = path.join(m.dir, 'node-dapp-call-guard-aside.json'); writeFileSync(f, '{"v":1'); await assert.rejects(m.open(NEXT), /node-dapp-call-guard-aside\.json cannot be read/);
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
