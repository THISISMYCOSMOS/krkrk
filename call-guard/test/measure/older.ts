// Criterion 12 `upgrade`, the third part: what the REAL 0.1.1-rc5 package wrote (the tgz that docs/gate3/SEALS.md has the hash of), met by this version.
//   node test/measure/older.ts [--per 10] [--only <text in a row>] [--without start|file|store]
// Every round is right when nothing is written and nothing is sent, the sentence says that an older version made it and this one cannot read it (not "no data", not "your first time", not "damaged"), what rc5
// wrote is there byte for byte, and rc5 itself opens it afterwards and goes on. The browser is fake-indexeddb with the official store over it (browser-level), so the databases have the names they have there;
// Node is real folders. The chain, the wallet and the SDK are the fakes of the unit tests: they are the same for both versions.
// --without: what the measurement is worth: this version without the look for older stores, without the number in the box of a backup, without the mark in the header of a store. Rows have to go wrong.
import '../virtual-level.ts';
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { BrowserLevel } from 'browser-level';
import { Level } from 'level';
import { SAY, NOTE } from '../../start/advice.ts';
import { isolatedLocks } from '../../vault/locks.ts';
import { Paper, Shelf } from '../backup-first.fixture.ts';
import { block, buildDeploy, chainOf, pageLiveness, sdkOf, sent } from '../deploy.fixture.ts';
import { SPELLED } from '../situations.fixture.ts';
import { ADDR, COIN, PSID, PW, edit, fakeFind, fakeProviders, memoryWorld, type WorldIo } from '../start.fixture.ts';

const PKG = path.resolve(import.meta.dirname, '..', '..'), arg = (n: string) => { const i = process.argv.indexOf(n); return i < 0 ? undefined : process.argv[i + 1]; };
const PER = Number(arg('--per') ?? 10), only = arg('--only') ?? '', without = arg('--without'), WORK = process.env.MEASURE_WORK ?? '/home/user/measure-work', TGZ = process.env.RC5_TGZ ?? '/mnt/project-files/call-guard-gate3-seals/pin/proof-kit-call-guard-0.1.1-rc5.tgz';
mkdirSync(WORK, { recursive: true }); const top = mkdtempSync(path.join(WORK, 'older-')); process.on('exit', () => rmSync(top, { recursive: true, force: true })); process.removeAllListeners('warning');
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), load = (p: string) => import(pathToFileURL(p).href) as Promise<any>;

// ---- the two packages
const sha = createHash('sha256').update(readFileSync(TGZ)).digest('hex'), sealed = /0\.1\.1-rc5 tgz ([0-9a-f]{64})/.exec(readFileSync(path.join(PKG, 'docs/gate3/SEALS.md'), 'utf8'))![1]; assert.equal(sha, sealed, 'this is not the rc5 package of SEALS.md');
execFileSync('tar', ['-xzf', TGZ, '-C', top]); const RC5 = path.join(top, 'package'); symlinkSync(path.join(PKG, 'node_modules'), path.join(RC5, 'node_modules')); assert.equal(JSON.parse(readFileSync(path.join(RC5, 'package.json'), 'utf8')).version, '0.1.1-rc5');
const old = { start: await load(path.join(RC5, 'dist/start/index.js')), core: await load(path.join(RC5, 'dist/src/index.js')), browser: await load(path.join(RC5, 'dist/src/browser.js')), vault: await load(path.join(RC5, 'dist/vault/index.js')) };
/** [file, what stands there, what stands there instead]. Code that moved: this script says so and stops. */
const WITHOUT: Record<string, [string, string, string][]> = {
  start: [['start/index.ts', 'if (older && !where) throw', 'if (false) throw'], ['start/index.ts', 'where = older && !older.aside ? null :', 'where ='], ['start/node.ts', 'const old = was ? undefined : olderFolders(', 'const old = true ? undefined : olderFolders(']],
  file: [['portable/inner.ts', "form === 'older' || form === 'newer' ? { why: form } : {}", '{}']], store: [['vault/vault.ts', "if (h && h.form !== 'cg2') throw", 'if (false) throw']],
};
const at = await (async () => {
  if (!without) return PKG; const dir = path.join(top, 'without'); mkdirSync(dir); for (const n of ['src', 'vault', 'portable', 'start', 'package.json']) cpSync(path.join(PKG, n), path.join(dir, n), { recursive: true }); symlinkSync(path.join(PKG, 'node_modules'), path.join(dir, 'node_modules'));
  for (const [file, from, to] of WITHOUT[without]) { const f = path.join(dir, file), was = readFileSync(f, 'utf8'); assert.equal(was.split(from).length, 2, `${file}: "${from}": the code moved, so this script has to`); writeFileSync(f, was.replace(from, () => to)); } return dir;
})();
const now = { start: await load(path.join(at, 'start/index.ts')), node: await load(path.join(at, 'start/node.ts')), core: await load(path.join(at, 'src/index.ts')), browser: await load(path.join(at, 'src/browser.ts')), vault: await load(path.join(at, 'vault/index.ts')) };

// ---- a browser and a disk
const SPEC: any = { contractAddress: ADDR, privateStateId: PSID, compiledContract: { name: 'Voting' } }, URI = 'http://indexer.test/api/v4/graphql', LANGS = ['ko', 'en'] as const; type Lang = (typeof LANGS)[number];
const TIMING = { waitMs: 400, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 };
const ask = <T>(r: IDBRequest<T>) => new Promise<T>((y, n) => { r.onsuccess = () => y(r.result); r.onerror = () => n(r.error); });
/** Every database of this browser, or the ones an app of this name has. */
const databases = async (name: string) => {
  const out: unknown[] = []; for (const { name: n } of (await indexedDB.databases()).filter((x) => x.name!.includes(name)).sort((a, b) => (a.name! < b.name! ? -1 : 1))) {
    const db = await ask(indexedDB.open(n!)); for (const t of db.objectStoreNames) { const s = db.transaction(t).objectStore(t); out.push(n, t, await ask(s.getAllKeys()), await ask(s.getAll())); } db.close();
  } return JSON.stringify(out, (_k, v) => (ArrayBuffer.isView(v) || v instanceof ArrayBuffer ? Buffer.from(v as Uint8Array).toString('base64') : v instanceof CryptoKey ? 'key' : v));
};
/** Every file under a folder (the lock file of LevelDB and its log of what it did are not data). */
const files = (dir: string): string => JSON.stringify(readdirSync(dir, { recursive: true, withFileTypes: true }).filter((x) => x.isFile() && !/^(LOCK|LOG|LOG\.old)$/.test(x.name)).map((x) => path.join(x.parentPath, x.name)).sort().map((f) => [f, readFileSync(f).toString('base64')]));
let apps = 0; class Old {
  io: WorldIo = memoryWorld(); name = `app-${++apps}`; locks = isolatedLocks(); lang: Lang; i: number; coin: string; shelf = new Shelf(); paper = new Paper(); dir = path.join(top, `d${apps}`);
  constructor(i: number) { this.i = i; this.lang = LANGS[i % 2]; this.coin = i % 5 === 3 ? SPELLED : COIN; }
  providers() { const p = fakeProviders(this.io, {}); p.walletProvider.getCoinPublicKey = () => this.coin; return p; }
  env(more: object = {}) { return { locks: this.locks, liveness: pageLiveness(this.locks), levelFactory: (n: string) => new BrowserLevel(n), chain: chainOf(this.io), sdk: sdkOf(this.io, this.next), find: fakeFind(), buildDeploy: buildDeploy(this.io, []), timing: TIMING, ...more }; }
  next = { nextState: undefined as any };
  /** The page (or program) of rc5. */
  rc5 = (more: object = {}) => old.start.startCallGuard({ providers: this.providers(), name: this.name, indexerUri: URI, lang: this.lang }, this.env(more));
  /** The page of this version. fresh: another browser of this person. */
  page = (o: { name?: string; paper?: boolean } = {}) => now.start.startCallGuard({ providers: this.providers(), name: o.name ?? this.name, indexerUri: URI, lang: this.lang, onBackupNeeded: () => {}, ...(o.paper ? {} : { backupStore: this.shelf.for() }) }, this.env(o.paper ? { autoFile: this.paper.file() } : {}));
  /** rc5 is used: some requests, a value of another kind in the private state, and (every second round) one under way when the page is closed. */
  async use(more: object = {}) {
    const extra = TOOK[this.i % TOOK.length]; this.next.nextState = (c: any) => ({ ...c, votes: c.votes + 1, extra }); const s = await this.rc5(more), j = await s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(j.ok, `rc5: ${j.advice?.text} ${j.error}`);
    for (let n = 0; n <= this.i % 3; n++) { const r = await j.contract.callTx.vote(BigInt(n)); assert.ok(r.ok, `rc5: a request: ${r.advice?.text} ${r.error?.stack}`); }
    if (this.i % 2) { edit(this.io, (w) => { w.landOnSubmit = false; }); assert.ok(!(await j.contract.callTx.vote(99n)).ok); }
    const b = await s.makeBackup(); assert.ok(b.ok, `rc5: ${b.advice?.text}`); const text: string = await b.file.text(); s.stop(); await wait(20); return { text, code: b.code as string, file: b.file.name as string };
  }
  /** rc5 again, on what is left: everything is there, and what was under way is finished. */
  async whole(more: object = {}) {
    edit(this.io, (w) => { w.landOnSubmit = true; }); block(this.io); const s = await this.rc5(more), j = await s.join(SPEC); assert.ok(j.ok, `rc5 cannot go on: ${j.advice?.text}`); await s.recover();
    assert.equal((await s.vault.forContract(ADDR).get(PSID)).votes, this.i % 3 + 1 + this.i % 2, 'rc5 has another state now'); s.stop(); await wait(20);
  }
}
/** Values that rc5 took (a Map, say, it refused). */
const TOOK: unknown[] = [null, 2n ** 70n, new Uint8Array([0, 255, 7]), [[1n, 'a'], [2n, 'b']], { owner: 'aa'.repeat(32), left: [1, 2.5] }, '한글 \u0000 \ud800', { a: { b: { c: [true, false] } } }, -1.5e-9, 'x'.repeat(20_000), {}];
/** What must never be said of it. */
const FALSE = /holds no (private )?data|first time|no data|not a backup file|damaged(?!, and nothing changed)|join as new|없어요\. 전에 참여|처음|백업 파일이 아니|손상/;
const says = (a: { kind: string; code: string; text: string } | undefined, code: string, text: string) => { assert.ok(a, 'it says nothing'); assert.deepEqual([a.kind, a.code, a.text], ['show', code, text]); assert.match(a.text, /예전 판|older version/); assert.match(a.text, /읽을 수 없어요|cannot read it/); assert.doesNotMatch(a.text, FALSE); };
const refused = async (open: () => Promise<any>): Promise<any> => { const e = await open().then((s) => { s.stop?.(); return undefined; }, (x) => x); assert.ok(e, 'it started'); return e; };

const ROWS: Record<string, (i: number) => Promise<void>> = {
  'browser: the page of this version opens it': async (i) => {
    const o = new Old(i); await o.use(); const was = await still(o), n = sent(o.io).length;
    for (let k = 0; k < 3; k++) { const e = await refused(() => o.page()); says(e.advice, 'unreadable', `${SAY.olderStore[o.lang]} ${NOTE.asideOlder[o.lang]}`); assert.equal(typeof e.setAside, 'function', 'and there is no way on'); }
    assert.equal(await still(o), was, 'something was written'); assert.equal(sent(o.io).length, n, 'something was sent'); await o.whole();
  },
  'browser: "OK", and it begins beside it': async (i) => {
    const o = new Old(i); await o.use(); const was = JSON.parse(await still(o)) as unknown[], n = sent(o.io).length, e = await refused(() => o.page()); await e.setAside(); const s = await o.page(), j = await s.joinAsNew(SPEC, { votes: 0, secret: 'anew' }); assert.ok(j.ok); s.stop(); await wait(20);
    const is = JSON.parse(await still(o)) as unknown[], of = (l: unknown[]) => { const m: unknown[] = []; for (let k = 0; k < l.length; k += 4) if (!String(l[k]).includes('-call-guard@')) m.push(l.slice(k, k + 4)); return m; };
    assert.deepEqual(of(is), of(was), 'the old data was changed'); assert.equal(sent(o.io).length, n, 'something was sent'); (await o.page()).stop(); await o.whole();
  },
  'a backup of it, on a new device: the file': async (i) => {
    const o = new Old(i), { text, code } = await o.use(), s = await o.page({ name: `${o.name}-new` }), was = await still(o), n = sent(o.io).length;
    for (const f of [text, new Blob([text])]) { const r = await s.restoreBackup(f, code); assert.equal(r.ok, false); says(r.advice, 'backup-unreadable', SAY.olderFile[o.lang]); }
    assert.equal(await still(o), was, 'something was written'); assert.equal(sent(o.io).length, n, 'something was sent'); s.stop();
  },
  'a backup of it, on a new device: the app\'s store': async (i) => {
    const o = new Old(i), { text, code } = await o.use(), { storeId } = await load(path.join(at, 'start/place.ts')), s = await o.page({ name: `${o.name}-new` }), id = await storeId(`${o.name}-new`, 'undeployed', code); o.shelf.data.set(id, { text, version: 'v0' }); const was = await still(o), n = sent(o.io).length;
    const r = await s.restoreBackup(null, code); assert.equal(r.ok, false); says(r.advice, 'backup-unreadable', SAY.olderFile[o.lang]); assert.equal(await still(o), was, 'something was written'); assert.deepEqual([...o.shelf.data], [[id, { text, version: 'v0' }]]); assert.equal(sent(o.io).length, n, 'something was sent'); s.stop();
  },
  'a backup of it, on a new device: a folder': async (i) => {
    // the file as rc5 names it: saved by hand, or the one it kept up to date by itself, before or after there was a code; and as a download calls the second one
    const o = new Old(i), { text, code, file } = await o.use(), label = file.split('-').find((x) => /^[0-9A-Z]{4}$/.test(x))!, name = [file.replace(o.name, `${o.name}-new`), `${o.name}-new-auto-${label}-2026-12-25-0900.cgbackup`, `${o.name}-new-auto-2026-12-25-0900.cgbackup`, file.replace('.cgbackup', ' (1).cgbackup')][i % 4];
    o.paper.files.set(name, text); const s = await o.page({ name: `${o.name}-new`, paper: true }); const was = await still(o), n = sent(o.io).length, r = await s.restoreBackup(null, code); assert.equal(r.ok, false); says(r.advice, 'backup-unreadable', SAY.olderFile[o.lang]);
    assert.deepEqual([...o.paper.files], [[name, text]], 'the folder was changed'); assert.equal(await still(o), was, 'something was written'); assert.equal(sent(o.io).length, n, 'something was sent'); s.stop();
  },
  'Node: a program of this version finds it in its folder': async (i) => {
    // rc5 had no start path for Node: the app gave it a journal of files, and the store was a folder of the app's choice, or right where the program was started
    const o = new Old(i), where = [o.dir, path.join(o.dir, 'level'), path.join(o.dir, 'cwd')][i % 3], dir = i % 3 === 2 ? path.join(o.dir, 'data') : o.dir, journal = () => new old.core.FileJournalStore(path.join(o.dir, 'journal'), PW); mkdirSync(where, { recursive: true }); mkdirSync(dir, { recursive: true });
    const more = () => { const j = journal(); return { journal: j, password: () => PW, levelFactory: (n: string) => new Level(path.join(where, n)) }; }; await o.use(more()); const was = files(o.dir), n = sent(o.io).length, cwd = process.cwd();
    const open = () => now.node.startCallGuardNode({ providers: o.providers(), name: o.name, indexerUri: URI, lang: o.lang, dir, password: PW, backup: 'remind' }, { chain: chainOf(o.io), sdk: sdkOf(o.io, {}), find: fakeFind(), timing: TIMING }); process.chdir(where); let e: any;
    try { for (let k = 0; k < 3; k++) { e = await refused(open); assert.deepEqual([e.advice?.kind, e.advice?.code], ['show', 'unreadable'], String(e)); assert.match(e.advice.text, /예전 판|older version/); assert.match(e.advice.text, /읽을 수 없어요|cannot read it/); assert.doesNotMatch(e.advice.text, FALSE); assert.ok(e.advice.text.includes(path.join(where, `${o.name}-call-guard`))); }
      assert.equal(files(o.dir), was, 'something was written'); assert.equal(sent(o.io).length, n, 'something was sent');
      await e.setAside(); const s = await open(); await s.close(); const is = new Map<string, string>(JSON.parse(files(o.dir))); for (const [f, t] of JSON.parse(was) as [string, string][]) assert.equal(is.get(f), t, `${f} was changed`); await o.whole(more());
    } finally { process.chdir(cwd); }
  },
  'the pieces, put together by hand: the store': async (i) => {
    const io = memoryWorld(), name = `piece-${++apps}`, value = { votes: BigInt(i), extra: TOOK[i % TOOK.length] }, opts = { name, accountId: COIN, password: () => PW, networkId: 'undeployed', chain: chainOf(io), locks: isolatedLocks(), signingKeys: 'include', levelFactory: (n: string) => new BrowserLevel(n) };
    const v = await old.vault.createVault(opts); await v.create(ADDR, PSID, value); const was = await databases(name), e = await refused(() => now.vault.createVault(opts)); assert.equal(e.name, 'VaultOlderError', String(e)); assert.match(e.message, /before 0\.2\.0 wrote this store/); assert.equal(await databases(name), was, 'something was written');
    assert.deepEqual(await (await old.vault.createVault(opts)).forContract(ADDR).get(PSID), value);
  },
  'the pieces, put together by hand: a journal': async (i) => {
    const io = memoryWorld(), dir = path.join(top, `j${++apps}`), name = `journal-${apps}`, web = i % 2 === 0, make = (k: any) => (web ? new k.browser.IndexedDbJournalStore(name, PW) : new k.core.FileJournalStore(dir, PW)), all = async () => (web ? databases(name) : files(dir)); let state: any = { votes: 0 }; const own = { get: async () => state, set: async (_: string, x: any) => { state = x; } };
    const guard = (k: any, waitMs = 60) => k.core.createCallGuard({ ...fakeProviders(io), privateStateProvider: { setContractAddress() {}, forContract: () => own, ...own } }, { journal: make(k), liveness: pageLiveness(isolatedLocks()), chain: chainOf(io), sdk: sdkOf(io, {}), waitMs, pollMs: 2, ttlMarginMs: 1_000, scope: COIN });
    const call = { compiledContract: {}, contractAddress: ADDR, privateStateId: PSID, circuitId: 'vote', args: [BigInt(i)] }; edit(io, (w) => { w.landOnSubmit = false; }); await guard(old).callTx(call).then(() => assert.fail("it landed"), (e: any) => { if (process.env.WHY) console.log("rc5:", e); }); await wait(30); const was = await all(), n = sent(io).length; assert.equal(n, 1);
    const g = guard(now), { entries, unreadable } = await g.pending(); assert.deepEqual([entries.length, unreadable.length], [0, 1]); assert.match(unreadable[0].error, /another form than this version reads/); await g.reconcile(); await assert.rejects(g.callTx(call), (e: any) => e.name === 'JournalUnreadableError' && now.core.wasNotSent(e));
    assert.equal(await all(), was, 'something was written'); assert.equal(sent(io).length, n, 'something was sent'); assert.equal(state.votes, 0); block(io); const [r] = await guard(old).reconcile(); assert.equal(r.outcome, 'stored'); assert.equal(state.votes, 1);
  },
};
/** The databases of this device, once nothing moves in them any more (a page that is closed ends the write it was at). */
async function still(o: Old) { for (let was = ''; ; await wait(60)) { const is = await databases(o.name); if (is === was) return was; was = is; } }
const names = Object.keys(ROWS).filter((n) => n.includes(only)); let wrong = 0; const done: number[] = []; console.log(`rc5: ${path.basename(TGZ)} ${sha}`);
for (const name of names) {
  let ok = 0; const why = new Set<string>();
  for (let i = 0; i < PER; i++) try { await ROWS[name](i); ok++; } catch (e: any) { why.add(`#${i} ${String(e?.message ?? e).split('\n').slice(0, 1).join(' ').slice(0, 240)}`); if (process.env.WHY) console.log(e); }
  wrong += PER - ok; done.push(PER); console.log(`${name}: ${ok} of ${PER}${why.size ? `\n   ${[...why].join('\n   ')}` : ''}`);
}
console.log(`= ${JSON.stringify({ rows: names.length, perRow: Math.min(...done), wrong })}`); process.exit(wrong && !without ? 1 : 0);
