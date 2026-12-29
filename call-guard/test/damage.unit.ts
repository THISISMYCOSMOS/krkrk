// I304, I305: every record and every file the start reads, damaged one at a time (cut short, one letter changed, empty, gone), in a browser and in Node. What must come of it:
//  - the app starts, the private state is the one that was there, and a request goes; or
//  - a request that nobody can read any more is said to be so, and nothing new goes past it (that is the one loss no copy can make good); or
//  - the start is refused with words for that place and with setAside(). Only for the key of a browser: everything else has a second place.
// Run: node test/damage.unit.ts [browser|node] [<part of a record's name, or in Node of the way: cut,letter>|both]. In Node each one takes 2 to 3 s, most of it the disk: npm test runs it in two parts. Of the many files of LevelDB and of the copies in Node only every fourth; every one of them: ALL=1.
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Level } from 'level';
import type { StartError, StartSession } from '../start/index.ts';
import { idbCopies } from '../start/copies.ts';
import { Browser, used } from './aside.fixture.ts';
import { fresh, state } from './backup-first.fixture.ts';
import { block, edit, memoryWorld } from './deploy.fixture.ts';
import { CODE, SPEC, dirWorld, openNode } from './node.fixture.ts';

const [only, part] = process.argv.slice(2), wanted = (x: string) => !part || part.split(',').some((y) => x.includes(y)); let doing = 'getting ready', since = Date.now();
/** What it is at, for the line that says that it did not end; TIMES=1 prints how long each one took. */
const step = (what: string) => { if (process.env.TIMES && Date.now() - since > 1_500) console.log(`TIME ${Date.now() - since} ms: ${doing}`); doing = what; since = Date.now(); };
setTimeout(() => { console.error(`no end within 280 s: ${seen.size ? [...seen.values()].flat().length : 0} done, ${bad.length} wrong${bad.length ? ` (${bad.join('; ')})` : ''}; at "${doing}" for ${Date.now() - since} ms`); process.exit(1); }, 280_000).unref();
const bytes = (b: Uint8Array, at = 0.6) => { const o = new Uint8Array(b); if (o.length) o[Math.floor(o.length * at)] ^= 1; return o; };
/** What damage does to a text or to bytes. null: it is gone. */
const WAYS: Record<string, <T extends string | Uint8Array>(v: T) => T | null> = {
  cut: (v) => v.slice(0, v.length >> 1) as typeof v,
  letter: (v) => (typeof v === 'string' ? `${v.slice(0, Math.floor(v.length * 0.6))}${v[Math.floor(v.length * 0.6)] === '0' ? '1' : '0'}${v.slice(Math.floor(v.length * 0.6) + 1)}` : bytes(v)) as typeof v,
  empty: (v) => v.slice(0, 0) as typeof v,
  gone: () => null,
};
const seen = new Map<string, string[]>(), bad: string[] = [];
const note = (place: string, way: string, what: string, came: string, ok: boolean) => { const k = `${place} | ${ok ? '' : 'WRONG: '}${came}`; seen.set(k, [...(seen.get(k) ?? []), `${way} ${what}`]); if (!ok) bad.push(`${way} ${what}: ${came}`); };
const within = <T>(p: Promise<T>, ms: number, what: string): Promise<T> => { let t: ReturnType<typeof setTimeout>; return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error(`no end: ${what}`)), ms); })]).finally(() => clearTimeout(t)); };
/** Words of a browser, for somebody who has a server; and the other way round. */
const PAGE = /\bpage\b|\btabs?\b|this site|"OK"/, PROGRAM = /setAside\(\)|\bdir\b/;

interface Place { name: string; was: number; start(): Promise<StartSession>; join(s: StartSession): Promise<any>; words: RegExp }
/** What came of it, and whether that is allowed. lost: the record is the only one of an open request. */
async function look(p: Place, where: string, lost: boolean, gone = false): Promise<[string, boolean]> {
  step(`${p.name} ${where}`);
  let s: StartSession; try { s = await within(p.start(), 20_000, 'the start'); } catch (e) {
    const x = e as StartError; if (!x.advice) return [`threw ${String(e).slice(0, 140)}`, false];
    return [`refused: ${x.advice.code}${x.setAside ? ' + setAside' : ''}: ${x.advice.text}`, p.name === 'browser' && /secret$/.test(where) && typeof x.setAside === 'function' && !p.words.test(x.advice.text)];
  }
  try {
    const rows = s.recovered.filter((r) => r.advice.code === 'unreadable'); if (rows.length) return [`starts, and says of the open request: ${rows[0].advice.text}`, lost && typeof rows[0].acknowledge === 'function' && !p.words.test(rows[0].advice.text)];
    const c = await p.join(s), v = (await state(s))?.votes; if (lost && gone && v === p.was - 1) return ['starts, and nothing tells that a request was open (the record itself is away, as after one that is done)', true]; if (v !== p.was) return [`starts with ${v} votes instead of ${p.was}`, false];
    let r = await within<any>(c.vote(9n), 15_000, 'a vote'); if (!r.ok && r.advice.code === 'saved') r = await within<any>(c.vote(9n), 15_000, 'a vote'); // ("that one is done": pressed once more)
    if (!r.ok) return [`starts, and the vote ends: ${r.advice.code}: ${r.advice.text}`, false];
    return ['goes on', true];
  } catch (e) { return [`threw later: ${String((e as Error)?.stack ?? e).slice(0, 300)}`, false]; }
  finally { await within(s.close(), 9_000, 'close').catch((e) => note(p.name, '', '', String(e), false)); }
}

// ---- a browser: every row of the official store and of the databases of ./start
type Db = [name: string, store: string, key: IDBValidKey, value: unknown][];
const all = <T>(r: IDBRequest<T>) => new Promise<T>((y, n) => { r.onsuccess = () => y(r.result); r.onerror = () => n(r.error); });
const openDb = (name: string) => all(indexedDB.open(name));
async function rows(app: string): Promise<Db> {
  const out: Db = []; for (const { name } of await indexedDB.databases()) if (name!.includes(app)) { const db = await openDb(name!); for (const t of db.objectStoreNames) { const s = db.transaction(t).objectStore(t), [k, v] = await Promise.all([all(s.getAllKeys()), all(s.getAll())]); k.forEach((x, i) => out.push([name!, t, x, v[i]])); } db.close(); }
  return out;
}
const put = async ([name, store, key]: Db[number], value: unknown) => { const db = await openDb(name), t = db.transaction(store, 'readwrite'); if (value === null) t.objectStore(store).delete(key); else t.objectStore(store).keyPath === null ? t.objectStore(store).put(value, key) : t.objectStore(store).put(value); await new Promise<void>((y, n) => { t.oncomplete = () => y(); t.onerror = () => n(t.error); }); db.close(); };
const text = (v: unknown): v is string | Uint8Array => typeof v === 'string' || v instanceof Uint8Array;
if (only !== 'node') {
  const b = new Browser(memoryWorld()); b.copies = () => idbCopies(`${b.name}-copies`, 'the copies of a page, 1'); await used(b); // one request done, and one cut before its answer
  { const s = await b.start(), c = await fresh(s); edit(b.io, (w) => { w.landOnSubmit = false; }); assert.equal((await c.vote(2n)).ok, false); await s.close(); edit(b.io, (w) => { w.landOnSubmit = true; }); block(b.io); }
  const levelName = `${b.name}-call-guard@undeployed`, level = async () => { const l = b.levels.get(levelName)!; if (l.status !== 'open') await l.open(); return l; };
  const inLevel = await (await level()).iterator().all(), inDb = await rows(b.name), world = JSON.stringify(b.io.read()), shelf = new Map(b.shelf.data);
  const back = async () => { const l = await level(); await l.clear(); await l.batch(inLevel.map(([key, value]) => ({ type: 'put' as const, key, value }))); for (const r of await rows(b.name)) await put(r, null); for (const r of inDb) await put(r, r[3]); b.io.write(JSON.parse(world)); b.shelf.data = new Map(shelf); };
  const place: Place = { name: 'browser', was: 2, start: () => b.start(), join: (s) => fresh(s), words: PROGRAM };
  const short = (x: string) => x.replaceAll(b.name, 'app').replace(/[0-9a-f]{20,}/g, (h) => `${h.slice(0, 6)}…`);
  for (const [way, f] of Object.entries(WAYS)) {
    for (const [k, v] of inLevel) { const what = `level ${short(k)}`; if (!wanted(what)) continue; await back(); const x = f(v), l = await level(); if (x === null) await l.del(k); else await l.put(k, x); note('browser', way, what, ...await look(place, what, false)); }
    for (const r of inDb) { const what = `${short(r[0])}/${r[1]} ${short(String(r[2]))}`; if (!wanted(what) || !text(r[3])) continue; await back(); await put(r, f(r[3])); note('browser', way, what, ...await look(place, what, /-journal\//.test(what), way === 'gone' && !/#id| salt/.test(what))); }
  }
}
// ---- Node: every file under dir (what only marks who runs apart)
if (only !== 'browser') {
  const root = mkdtempSync(path.join(tmpdir(), 'cg-damage-')); process.on('exit', () => rmSync(root, { recursive: true, force: true })); process.removeAllListeners('warning');
  const base = path.join(root, 'base'), at = (r: string) => ({ world: path.join(r, 'world'), dir: path.join(r, 'data') }), o = (r: string) => ({ recoveryCode: CODE, backupDir: path.join(r, 'backup') });
  { const s = await openNode(at(base), o(base)), j: any = await s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok((await j.contract.callTx.vote(1n)).ok); writeFileSync(path.join(base, 'world', 'hold'), ''); assert.equal((await j.contract.callTx.vote(2n)).ok, false); await s.close(); rmSync(path.join(base, 'world', 'hold')); }
  const every = (l: string[]) => { let n = 0; return l.filter((f) => process.env.ALL || !/\.(ldb|copy)$/.test(f) || n++ % 4 === 0); }, files = every((readdirSync(path.join(base, 'data'), { recursive: true }) as string[]).filter((f) => statSync(path.join(base, 'data', f)).isFile() && !/alive|\/(LOCK|LOG|LOG\.old)$/.test(f)).sort()); let n = 0;
  for (const [way, f] of Object.entries(WAYS)) for (const file of files) {
    const what = file.replace(/[^/]*call-guard@undeployed\//g, '').replace(/[0-9a-f]{20,}/g, (h) => `${h.slice(0, 6)}…`); if (!wanted(`${way} ${what}`)) continue;
    const r = path.join(root, `r${++n}`), t = path.join(r, 'data', file); cpSync(base, r, { recursive: true }); const x = f(new Uint8Array(readFileSync(t))); if (x === null) rmSync(t); else writeFileSync(t, x); block(dirWorld(path.join(r, 'world')));
    const place: Place = { name: 'node', was: 2, start: () => openNode(at(r), o(r)), join: async (s) => { const j: any = await s.join(SPEC); assert.ok(j.ok, j.advice?.text); return { vote: (v: bigint) => j.contract.callTx.vote(v) }; }, words: PAGE };
    note('node', way, what, ...await look(place, what, /journal\//.test(what), way === 'gone' && /entry$/.test(what))); rmSync(r, { recursive: true, force: true });
  }
}
// ---- Node: both places at once, another password, no right to the disk
if (only !== 'browser' && wanted('both')) {
  step('both places at once'); const root = mkdtempSync(path.join(tmpdir(), 'cg-damage2-')); process.on('exit', () => rmSync(root, { recursive: true, force: true })); process.removeAllListeners('warning'); const said: string[] = []; process.on('warning', (w) => { if ((w as { code?: string }).code === 'CALL_GUARD_DAMAGED') said.push(w.message); });
  const at = { world: path.join(root, 'world'), dir: path.join(root, 'data') }, o = { recoveryCode: CODE, backupDir: path.join(root, 'backup') }, app = path.join(at.dir, 'node-dapp-call-guard@undeployed');
  const refused = async (more = {}): Promise<StartError> => { const e = await openNode(at, { ...o, ...more }).then(async (s) => { await s.close(); return null; }, (x) => x); assert.ok(e?.advice, `started, or threw ${String(e?.stack)}`); assert.ok(!PAGE.test(e.advice.text), e.advice.text); return e; };
  const votes = async () => { const s = await openNode(at, o), j: any = await s.join(SPEC); assert.ok(j.ok, j.advice?.text); const n = (await state(s)).votes; await s.close(); return n; };
  { const s = await openNode(at, o), j: any = await s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok((await j.contract.callTx.vote(1n)).ok); await s.close(); }
  const there = () => (readdirSync(at.dir, { recursive: true }) as string[]).filter((f) => /damaged/.test(f) && !/damaged[^/]*\//.test(f)), level = path.join(app, 'level', 'node-dapp-call-guard@undeployed');
  const other = await refused({ password: 'Another-Password-2' }); assert.equal(other.advice.code, 'device-secret-changed'); assert.deepEqual(there(), [], 'another password moves nothing');
  // the store broken, and started with another password: nothing is moved either; then with the right one it is filled again
  writeFileSync(path.join(level, 'CURRENT'), ''); assert.equal((await refused({ password: 'Another-Password-2' })).advice.code, 'device-secret-changed'); assert.deepEqual(there(), []);
  assert.deepEqual(await Promise.all([votes(), votes()]), [1, 1], 'two that start at once'); assert.equal(there().length, 1, 'put beside once'); await new Promise((r) => setTimeout(r, 20)); assert.equal(said.length, 1); assert.ok(said[0].includes(there()[0]), said[0]);
  // the second copies gone wrong as a whole, then the store: each time the other one
  writeFileSync(path.join(app, 'copies', 'salt'), 'zz'); assert.equal(await votes(), 1); writeFileSync(path.join(level, 'CURRENT'), ''); assert.equal(await votes(), 1); assert.equal(there().length, 3);
  // both: refused with a way on, and after setAside() it goes on from the backup
  writeFileSync(path.join(app, 'copies', 'salt'), 'zz'); writeFileSync(path.join(level, 'CURRENT'), ''); const both = await refused(); assert.equal(both.advice.code, 'unreadable'); assert.match(both.advice.text, /setAside\(\)/); assert.equal(there().length, 3); await both.setAside!(); assert.equal(await votes(), 1, 'from the backup');
  // the set that counts now is mended as well
  const now = path.join(at.dir, 'node-dapp-call-guard@undeployed@1'); writeFileSync(path.join(now, 'level', 'node-dapp-call-guard@undeployed', 'CURRENT'), ''); assert.equal(await votes(), 1); assert.equal(there().length, 4);
  // a disk that fails is no damage: nothing is moved, and the words are for a program
  rmSync(path.join(now, 'copies'), { recursive: true }); writeFileSync(path.join(now, 'copies'), ''); const disk = await refused(); assert.equal(disk.advice.code, 'storage-unavailable'); assert.equal(disk.setAside, undefined); assert.equal(there().length, 4);
  // in the hands of a program that does not know these locks: no damage either (10 s are waited for it)
  rmSync(path.join(now, 'copies')); const held = new Level(path.join(now, 'level', 'node-dapp-call-guard@undeployed')); await held.open(); const busy = await refused(); await held.close(); assert.equal(busy.advice.code, 'storage-unavailable'); assert.match(busy.advice.text, /The disk that dir is on/); assert.equal(there().length, 4);
  const which = path.join(at.dir, readdirSync(at.dir).find((f) => f.endsWith('-aside.json'))!), good = readFileSync(which);
  for (const f of ['cut', 'empty', 'letter']) { writeFileSync(which, f === 'letter' ? good.toString().replace('"now":1', '"now":"') : WAYS[f](good)!); const e = await refused(); assert.equal(e.advice.code, 'unreadable'); assert.match(e.advice.text, /-aside\.json/); }
  writeFileSync(which, good); assert.equal(await votes(), 1);
  console.log('ok I305 either place fills the other; another password and a failing disk move nothing');
}
step('end'); for (const [k, l] of seen) console.log(`\n${k}\n${l.map((x) => `   ${x}`).join('\n')}`);
console.log(bad.length, 'wrong'); process.exit(bad.length ? 1 : 0);
