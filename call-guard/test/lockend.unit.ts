// What a lock or a wait does when the other side has ended, is another program by now, or never answers (I428-I432).
//   node test/lockend.unit.ts [I428 … I432: only that one]
// 1 runs in a process of its own that says it is a Mac (process.platform, set before the package is loaded): there the system does not say when a thread ended.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { hostname } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { tempDir } from './tmp.ts';

const HERE = fileURLToPath(import.meta.url), PW = 'Lockend-unit-Passw0rd', sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), ok = (m: string) => console.log(`ok ${m}`);
const soon = <T>(p: Promise<T>, ms: number, what: string) => Promise.race([p, sleep(ms).then(() => { throw new Error(`no answer: ${what}`); })]) as Promise<T>;
if (process.argv[2] === 'mac') await mac(); else await main();

async function mac() {
  await import('level'); Object.defineProperty(process, 'platform', { value: 'darwin' });
  const { fileLocks } = await import('../start/filelocks.ts'), { thisOwner, ownerState } = await import('../src/lock/owner.ts');
  if (!isMainThread) {
    await fileLocks(workerData).request('k', {}, async () => { const o = thisOwner(); parentPort!.postMessage({ ...o, start: `m${Number(o.start!.slice(1)) + 1}` }); setInterval(() => {}, 1000); await new Promise(() => {}); });
    return;
  }
  const dir = tempDir('lockend-mac-'), l = fileLocks(dir), get = () => l.request('k', { ifAvailable: true }, async (x) => !!x); await l.request('warm', {}, () => {});
  const w = new Worker(new URL(import.meta.url), { argv: ['mac'], workerData: dir }), owner = await new Promise<any>((r) => w.once('message', r));
  // the clocks of two threads can be a ms apart: the record of the worker says so here
  for (const f of fs.readdirSync(path.join(dir, 'alive')).filter((x) => x.endsWith('.json'))) { const at = path.join(dir, 'alive', f), r = JSON.parse(fs.readFileSync(at, 'utf8')); if (r.run === owner.run) fs.writeFileSync(at, JSON.stringify({ ...r, start: owner.start })); }
  assert.notEqual(ownerState(owner), 'gone', 'it is at work'); await sleep(600); assert.equal(await get(), false, 'taken from a worker that is at work');
  // looking must not have let go of the lock the system has on the worker's database (one process has one, and a second open of the file ends it): another process still finds it taken
  const runs = fs.readdirSync(path.join(dir, 'alive')).filter((x) => x.endsWith('.json') && JSON.parse(fs.readFileSync(path.join(dir, 'alive', x), 'utf8')).run === owner.run), opens = `import('level').then(async ({ Level }) => { try { await new Level(${JSON.stringify(path.join(dir, 'alive', runs[0].slice(0, 32)))}, { createIfMissing: false }).open(); console.log('open'); } catch (e) { console.log(e.cause?.code); } })`;
  assert.equal(spawnSync(process.execPath, ['-e', opens], { encoding: 'utf8', cwd: path.dirname(HERE) }).stdout.trim(), 'LEVEL_LOCKED', 'the look took away the lock that says to others that this worker is there');
  await w.terminate(); assert.equal(ownerState(owner), 'gone'); const end = Date.now() + 5_000; let had = false; while (!(had = await get()) && Date.now() < end) await sleep(50);
  assert.ok(had, 'a worker that ended keeps its lock for as long as the process lives'); console.log('fine'); process.exit(0);
}

async function main() {
  const want = (id: string) => !process.argv[2] || process.argv[2] === id;
  if (want('I428')) { const r = spawnSync(process.execPath, [HERE, 'mac'], { encoding: 'utf8', timeout: 60_000 }); assert.ok(r.stdout.includes('fine'), `${r.stdout}${r.stderr}`); ok('I428: where the system does not say when a thread ended, a worker that was terminated lets go of its lock, and one that is at work keeps it'); }

  const { FileJournalStore } = await import('../src/journal/file.ts');
  const entry = (key: string) => ({ key, id: 'a', contractAddress: 'c', privateStateId: 'p', circuitId: 'v', phase: 'built', owner: { pid: 0, host: 'h', run: 'r' }, nextPrivateState: 1, createdAt: '1', updatedAt: '1' }) as any;
  if (want('I429')) { // the holder was killed inside put(), and its pid is this process' parent now (start: as a Mac writes it, so nobody can tell)
    const dir = tempDir('lockend-pid-'), j = new FileJournalStore(dir, PW, { holdStaleMs: 300 }), key = 'k', f = path.join(dir, `${key}.lock`), lock = (ago: number, n: string) => fs.writeFileSync(f, JSON.stringify({ pid: process.ppid, host: hostname(), run: 'other', start: 'm1', thread: 'w0', at: Date.now() - ago, n }));
    await j.create(entry(key)); lock(400, 'left-behind'); let done = false; const p = j.put(entry(key)).then(() => { done = true; }); await sleep(100); assert.equal(done, false, 'broken at the first look: after a sleep the holder may be about to write');
    await soon(p, 6_000, 'the lock of a pid that another program has now'); assert.deepEqual(fs.readdirSync(dir).filter((x) => /lock|brk/.test(x)), []);
    lock(0, 'young-lock'); const q = new FileJournalStore(dir, PW), t = q.put(entry(key)); await sleep(700); assert.ok(fs.existsSync(f), 'a young lock was broken'); fs.rmSync(f); await t;
    ok('I429: off Linux the lock of one write whose holder ended and whose pid is another program\'s by now is free after holdStaleMs, once it was seen to stand still; not before');
  }
  const { fileCopies, WrongPasswordError } = await import('../start/files.ts'), copy = (n: number) => ({ meta: { generation: n } as any, value: { n } });
  if (want('I430')) { // `check` was cleared away
    const dir = tempDir('lockend-check-'), c = path.join(dir, 'check'); await fileCopies(dir, PW).put('k', copy(1)); fs.rmSync(c);
    const wrong = fileCopies(dir, `${PW}2`); await assert.rejects(wrong.ready(), WrongPasswordError); await assert.rejects(wrong.put('k2', copy(2))); assert.equal(fs.existsSync(c), false, 'locked with the wrong password');
    const right = fileCopies(dir, PW); await right.ready(); assert.ok(fs.existsSync(c)); assert.deepEqual((await right.get('k'))!.value, { n: 1 });
    const none = tempDir('lockend-none-'); await fileCopies(none, `${PW}2`).ready(); await fileCopies(none, PW).put('k', copy(1)); await assert.rejects(fileCopies(none, `${PW}2`).ready(), WrongPasswordError);
    const two = tempDir('lockend-two-'), a = fileCopies(two, PW), b = fileCopies(two, `${PW}2`); await Promise.all([a.ready(), b.ready()]); await a.put('k', copy(1)); await assert.rejects(b.put('k2', copy(2)), WrongPasswordError);
    ok('I430: with its check gone a folder is opened by the password of what is in it and no other; nothing is sealed with another one; an empty folder is locked by the first thing kept in it');
  }
  const { openNode, CODE, SPEC } = await import('./node.fixture.ts'), { fileLocks } = await import('../start/filelocks.ts'), { StartError } = await import('../start/node.ts');
  const place = () => { const at = tempDir('lockend-node-'); return { w: { world: path.join(at, 'world'), dir: path.join(at, 'data') }, backupDir: path.join(at, 'backup') }; }, sub = (dir: string) => path.join(dir, fs.readdirSync(dir).find((x) => x.includes('-call-guard@'))!);
  if (want('I430')) { // the whole start: the wrong password, with `check` gone and with every copy gone
    const { w, backupDir } = place(), opts = { backupDir, recoveryCode: CODE }; const s = await openNode(w, opts); assert.ok((await s.joinAsNew(SPEC, { votes: 0 })).ok); await s.close(); const at = path.join(sub(w.dir), 'copies');
    for (const x of ['check', '.copy']) {
      for (const f of fs.readdirSync(at)) if (f === 'check' || f.endsWith(x)) fs.rmSync(path.join(at, f));
      await assert.rejects(openNode(w, { ...opts, password: `${PW}2` }), (e: any) => { assert.ok(e instanceof StartError, String(e)); assert.equal(e.advice.code, 'device-secret-changed', e.advice.text); return true; });
      assert.equal(fs.existsSync(path.join(at, 'check')), false, 'locked with the wrong password'); const t = await openNode(w, opts); assert.ok((await t.join(SPEC)).ok); await t.close(); assert.deepEqual(fs.readdirSync(sub(w.dir)).filter((f) => f.includes('damaged')), [], 'a folder that was whole was put aside as damaged');
    }
    // a salt that is damaged is drawn anew while the folder is this process' alone
    const salt = path.join(sub(w.dir), 'payments', 'salt'); fs.writeFileSync(salt, 'cut'); let seen: string | undefined; const real = fileLocks(path.join(sub(w.dir), 'locks'));
    const u = await openNode({ ...w, env: { locks: { ...real, request: (name: string, o: any, fn: any) => real.request(name, o, async (l: any) => { const r = await fn(l); if (name.startsWith('call-guard-level:')) seen ??= fs.existsSync(salt) ? fs.readFileSync(salt, 'utf8') : ''; return r; }) } as any } }, opts); await u.close(); assert.equal(seen, '', 'the damaged salt was still there when the lock was let go');
    ok('I430: a start with a wrong password says so when `check` is gone, or every copy, and the right one goes on afterwards with nothing put aside; a damaged salt is taken away under the lock of the start');
  }
  if (want('I431')) { // another process stands at its terminal
    const { w, backupDir } = place(), first = await openNode(w, { backupDir, recoveryCode: CODE }); await first.close(); fs.rmSync(sub(w.dir), { recursive: true }); fs.rmSync(backupDir, { recursive: true });
    fs.mkdirSync(path.join(w.dir, 'node-dapp-call-guard@undeployed'), { recursive: true }); const name = path.basename(sub(w.dir)); let free = () => {}; const locks = fileLocks(path.join(w.dir, name, 'locks')), busy = locks.request('call-guard-node:prepare', {}, () => new Promise<void>((r) => { free = r; })); await sleep(50);
    const said: string[] = [], on = (e: any) => { said.push(e.message); }; process.on('warning', on); const s = await soon(openNode({ ...w, env: { locks, prepareMs: 200 } }, { backupDir, recoveryCode: CODE }), 8_000, 'a start beside a process whose person was not there'); await sleep(20); process.off('warning', on);
    assert.ok(said.some((x) => /Another process that shares this folder is setting up the backup/.test(x)), said.join('\n')); free(); await busy; const j = await s.joinAsNew(SPEC, { votes: 0 }); assert.ok(j.ok); const r1 = await j.contract.callTx.vote(); assert.deepEqual([r1.ok, (r1 as any).advice?.code, (r1 as any).sendAgain], [false, 'backup-first', true]); let r2: any = r1; for (let i = 0; i < 40 && !r2.ok; i++) { assert.ok(r2.sendAgain, r2.advice.text); await sleep(250); r2 = await j.contract.callTx.vote(); } assert.ok(r2.ok, 'once the other one is through a later press goes'); await s.close();
    ok('I431: a start waits for another process that prepares the backup for a while, says so and goes on; its first request prepares the backup then, and a press after that goes');
  }
  if (want('I432')) { // a browser's database that says nothing, then answers
    const { default: _, ...fake } = await import('fake-indexeddb'), real = new (fake as any).IDBFactory(), { inTime } = await import('../src/core/opening.ts');
    let closed = 0; await assert.rejects(inTime(sleep(80).then(() => 1), 'x', () => { closed++; }, undefined, 5), /did not open within/); await sleep(100); assert.equal(closed, 1, 'one that comes late is closed'); assert.equal(await inTime(sleep(20).then(() => 1), 'x', () => {}, undefined, 5), 1);
    const timers = globalThis.setTimeout; (globalThis as any).setTimeout = (f: any, ms: number, ...a: any[]) => timers(f, ms === 1_000 ? 5 : ms, ...a);
    try {
      const { IndexedDbJournalStore } = await import('../src/journal/indexeddb.ts'), { idbCopies } = await import('../start/copies.ts'), { idbAuto } = await import('../start/autofile.ts'); let silent = true;
      const idb = { open: (...a: any[]) => (silent ? {} : real.open(...a)), databases: async () => [{ name: 'auto' }] } as any, limit = (p: Promise<unknown>, what: string) => new Promise<unknown>((r, no) => { const t = timers(() => no(new Error(`no answer: ${what}`)), 3_000); p.then((v) => { clearTimeout(t); r(v); }, (e) => { clearTimeout(t); no(e); }); });
      const j = new IndexedDbJournalStore('j', PW, idb), c = idbCopies('copies', PW, idb), a = idbAuto('auto', 'me', idb);
      for (const [what, f] of [['journal', () => j.get('k')], ['copies', () => c.get('k')], ['auto', () => a.get()]] as const) await assert.rejects(limit(f(), what), /did not open within/, what);
      silent = false; assert.equal(await limit(j.get('k'), 'journal'), null); assert.equal(await limit(c.get('k'), 'copies'), null);
      (await (j as any).db).close(); silent = true; await assert.rejects(limit(j.get('k'), 'journal again'), /did not open within/); silent = false; assert.equal(await limit(j.get('k'), 'journal again'), null);
      // the states: midnight-js opens browser-level anew at each visit; and the look for older stores, with and without databases()
      const { createVault } = await import('../vault/index.ts'), { olderStores } = await import('../start/older.ts'), { BrowserLevel } = await import('browser-level'), { memoryLocks } = await import('../vault/locks.ts'), was = (globalThis as any).indexedDB; let asked = 0; (globalThis as any).indexedDB = { open: (...a: any[]) => { asked++; return idb.open(...a); } };
      try {
        const open = () => createVault({ name: 'v', accountId: 'me', password: () => PW, networkId: 'undeployed', chain: { genesis: async () => 'ab'.repeat(32) } as any, signingKeys: 'include', copies: idbCopies('copies', PW, real), locks: memoryLocks(), levelFactory: (n: string) => new BrowserLevel(n) as any });
        const v = await limit(open(), 'states') as Awaited<ReturnType<typeof open>>, at = v.forContract('a1'.repeat(32)); await at.set('x', { n: 1 }); silent = true; asked = 0; await assert.rejects(limit(at.get('x'), 'states, a page that is open'), (e: any) => /did not open within/.test(String(e.cause?.cause?.message ?? e.cause?.message ?? e.message))); assert.equal(asked, 1); silent = false; assert.deepEqual(await limit(at.get('x'), 'states again'), { n: 1 });
        silent = true; asked = 0; await assert.rejects(limit(open(), 'states, at the start')); assert.equal(asked, 1, 'one limit, and not one for every form of the password');
      } finally { (globalThis as any).indexedDB = was; }
      for (const databases of [undefined, async () => { throw new Error('not here'); }, () => new Promise(() => {})]) await assert.rejects(limit(olderStores('app', 'undeployed', { ...idb, databases }), 'the look for older stores'), /did not open within/);
      const had = (globalThis as any).indexedDB; (globalThis as any).indexedDB = idb; const { deviceSecret } = await import('../vault/secret.ts'), { adviceForFailure, SAY, textOf } = await import('../start/advice.ts'); silent = true;
      try {
        const secret = deviceSecret('s'); for (const [what, f] of [['device secret', secret], ['journal', () => new IndexedDbJournalStore('j2', PW, idb).get('k')]] as const) {
          const e = await limit(Promise.resolve().then(f as () => Promise<unknown>), what).then(() => assert.fail(what), (x) => x); for (const l of ['ko', 'en'] as const) assert.deepEqual([adviceForFailure(e, 'storage-unavailable', l).code, adviceForFailure(e, 'storage-unavailable', l).text], ['storage-unavailable', SAY.storeFailed[l]], `${what}: ${e}`);
        }
        silent = false; assert.equal(typeof await limit(Promise.resolve(secret()), 'the secret later'), 'string'); assert.equal(adviceForFailure(new Error('IndexedDB is not available'), 'storage-unavailable', 'en').text, textOf('storage-unavailable', 'en'), 'a window that keeps nothing: as before');
      } finally { (globalThis as any).indexedDB = had; }
    } finally { globalThis.setTimeout = timers; }
    ok('I432: a database that never answers is given up on after 10 s, in the journal, the copies, the device secret, the record of the backup, the states and the look for older stores, and the person is told to reload, not to leave a private window; the next use asks again; one that comes late is closed');
  }
  process.exit(0);
}
