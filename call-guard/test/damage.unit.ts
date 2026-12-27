// I304, I305: every record and every file the start reads, damaged one at a time (cut short, one letter changed, empty, gone), in a browser and in Node. What must come of it:
//  - the app starts, the private state is the one that was there, and a request goes; or
//  - a request that nobody can read any more is said to be so, and nothing new goes past it (that is the one loss no copy can make good); or
//  - the start is refused with words for that place and with setAside(). Never for data that a copy still holds.
// Run: node test/damage.unit.ts [browser|node] [<part of a record's name>]
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MemoryLevel } from 'memory-level';
import type { StartError, StartSession } from '../start/index.ts';
import { idbCopies } from '../start/copies.ts';
import { Browser, used } from './aside.fixture.ts';
import { fresh, state } from './backup-first.fixture.ts';
import { block, edit, memoryWorld } from './deploy.fixture.ts';
import { CODE, SPEC, dirWorld, openNode } from './node.fixture.ts';

const [only, part] = process.argv.slice(2), limit = setTimeout(() => { console.error('no end within 280 s'); process.exit(1); }, 280_000); limit.unref();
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
async function look(p: Place, lost: boolean): Promise<[string, boolean]> {
  let s: StartSession; try { s = await within(p.start(), 20_000, 'the start'); } catch (e) {
    const x = e as StartError; if (!x.advice) return [`threw ${String(e).slice(0, 140)}`, false];
    return [`refused: ${x.advice.code}${x.setAside ? ' + setAside' : ''}: ${x.advice.text}`, typeof x.setAside === 'function' && !p.words.test(x.advice.text)];
  }
  try {
    const rows = s.recovered.filter((r) => r.advice.code === 'unreadable'); if (rows.length) return [`starts, and says of the open request: ${rows[0].advice.text}`, lost && typeof rows[0].acknowledge === 'function' && !p.words.test(rows[0].advice.text)];
    const c = await p.join(s), v = (await state(s))?.votes; if (v !== p.was) return [`starts with ${v} votes instead of ${p.was}`, false];
    let r = await within<any>(c.vote(9n), 15_000, 'a vote'); if (!r.ok && r.advice.code === 'saved') r = await within<any>(c.vote(9n), 15_000, 'a vote'); // ("that one is done": pressed once more)
    if (!r.ok) return [`starts, and the vote ends: ${r.advice.code}: ${r.advice.text}`, false];
    return ['goes on', true];
  } catch (e) { return [`threw later: ${String((e as Error)?.stack ?? e).slice(0, 300)}`, false]; }
  finally { await within(s.close(), 9_000, 'close').catch((e) => note(p.name, '', '', String(e), false)); }
}
export { seen, bad, note, look, WAYS, PAGE, PROGRAM, only, part };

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
    for (const [k, v] of inLevel) { const what = `level ${short(k)}`; if (part && !what.includes(part)) continue; await back(); const x = f(v), l = await level(); if (x === null) await l.del(k); else await l.put(k, x); note('browser', way, what, ...await look(place, false)); }
    for (const r of inDb) { const what = `${short(r[0])}/${r[1]} ${short(String(r[2]))}`; if ((part && !what.includes(part)) || !text(r[3])) continue; await back(); await put(r, f(r[3])); note('browser', way, what, ...await look(place, /-journal\//.test(what))); }
  }
}
for (const [k, l] of seen) console.log(`\n${k}\n${l.map((x) => `   ${x}`).join('\n')}`);
console.log(bad.length, 'wrong'); process.exit(bad.length ? 1 : 0);
