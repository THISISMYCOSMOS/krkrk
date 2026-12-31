// What the Node start path keeps as files (start/files.ts, I223, I224): the copies, the official Level folder shared by processes, and the
// folder for the backups, in which several devices write at the same moment.      node test/node.files.unit.ts
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fork } from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { tempDir } from './tmp.ts';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Level } from 'level';
import { fileCopies, folderStore, levelIn, wroteIn, WrongPasswordError } from '../start/files.ts';
import { fileLocks } from '../start/filelocks.ts';
import { createVault, memoryLocks } from '../vault/index.ts';

const HERE = fileURLToPath(import.meta.url), tmp = () => tempDir('cg-files-'), ok = (m: string) => console.log(`ok ${m}`), PW = 'Files-Test-Pass!x9Q';
const BOX = (x: unknown) => JSON.stringify({ format: 'call-guard-backup', v: 2, x }), ID = 'a'.repeat(52);

if (process.argv[2] === 'level') { // opens, writes and closes like the official provider, as fast as it can
  const [, , , dir, tag] = process.argv, locks = fileLocks(`${dir}-locks`);
  for (let i = 0; i < 60; i++) { const db = levelIn(dir, locks); await db.open(); await db.put(`${tag}-${i}`, String(i)); await db.close(); }
  process.send!('done'); process.disconnect?.();
} else if (process.argv[2] === 'peek') { // can it be opened, without any lock of ours?
  const db = new Level(process.argv[3]); process.send!(await db.open().then(() => 'open', (e) => e.cause?.code)); await db.close().catch(() => {}); process.disconnect?.();
} else if (process.argv[2] === 'store') { // a device that writes into its own file, and says what it was told went in
  const [, , , dir, by] = process.argv, s = folderStore(dir); let mine = '';
  for (let i = 0; i < 150; i++) { const now = await s.get(ID, { by }), text = BOX(`${by}${i}`); if (now?.text) if (now.text !== mine) throw new Error(`${by} finds ${now.text}`); if ((await s.put(ID, text, { ifVersion: now?.version ?? null, by })).ok) mine = text; }
  process.send!(mine); process.disconnect?.();
} else await main();

async function main() {
  const crowd = (job: string, dir: string, tags: string[]) => Promise.all(tags.map((t) => new Promise<any>((r, no) => { const k = fork(HERE, [job, dir, t]); k.once('message', r); k.once('exit', (c) => c && no(new Error(`${job} ${t} ended with ${c}`))); })));

  { // I857: what this device noted of the backup folder, cut at every write of the first try there (a file that is written, noted, taken away): "it was here" only where a file of its own is there, or was taken by somebody else
    const F = fs as any, names = ['openSync', 'fsyncSync', 'renameSync', 'linkSync', 'rmSync'] as const, real = Object.fromEntries(names.map((n) => [n, F[n]])); let all = 0;
    for (let at = 1; ; at++) {
      const top = tmp(), dir = path.join(top, 'backup'), notes = path.join(top, 'data', 'backup-places'), wrote = wroteIn(notes); fs.mkdirSync(dir); fs.mkdirSync(path.dirname(notes)); let n = 0; const s = folderStore(dir, undefined, wrote);
      for (const k of names) F[k] = (...a: any[]) => { if (n >= at || ++n === at) throw Object.assign(new Error('killed here'), { code: 'KILLED' }); return real[k](...a); }; syncBuiltinESMExports(); // (dead: nothing after it is done either, so what a program would tidy up stays)
      let cut = false; try { const p = await s.put(ID, BOX('try'), { ifVersion: null }); assert.ok(p.ok); await s.delete!(ID, p.ok ? { ifVersion: p.version } : {}); } catch (e: any) { assert.equal(e.code, 'KILLED', String(e)); cut = true; } finally { Object.assign(F, real); syncBuiltinESMExports(); }
      if (!cut) { all = at - 1; assert.equal(wrote.into(dir), 'never'); break; }
      const said = `I857 cut at write ${at}: nothing of this device was kept there, and it is said to be missing`; if (!fs.readdirSync(dir).some((x) => x.endsWith('.cgbackup'))) assert.equal(wrote.into(dir), 'never', said);
      const now = (await s.get(ID))?.version ?? null, p = await s.put(ID, BOX('try again'), { ifVersion: now }); assert.ok(p.ok); await s.delete!(ID); assert.equal(wrote.into(dir), 'never', `${said}, after the next try`);
    }
    assert.ok(all > 10); const top = tmp(), dir = path.join(top, 'backup'), notes = path.join(top, 'data', 'backup-places'), wrote = wroteIn(notes), s = folderStore(dir, undefined, wrote); fs.mkdirSync(dir); fs.mkdirSync(path.dirname(notes)); assert.ok((await s.put(ID, BOX(1), { ifVersion: null })).ok); const [file] = fs.readdirSync(dir);
    // the file stays where it cannot be taken away, and is known all the same. Taken by somebody else, or the folder with it: it was here
    F.rmSync = (f: string, ...a: any[]) => { if (f === path.join(dir, file)) throw Object.assign(new Error('EACCES'), { code: 'EACCES', syscall: 'rm' }); return real.rmSync(f, ...a); }; syncBuiltinESMExports(); try { await assert.rejects(s.delete!(ID), /EACCES/); } finally { F.rmSync = real.rmSync; syncBuiltinESMExports(); }
    assert.ok(fs.existsSync(path.join(dir, file))); assert.equal(wrote.into(dir), 'here', 'I857 a file that could not be taken away'); fs.rmSync(dir, { recursive: true }); assert.equal(wrote.into(dir), 'here'); assert.equal(wrote.into(`${dir}-2`), 'elsewhere');
    ok(`I857 cut at each of the ${all} writes of the first try of a backup folder: nothing is said to be missing from it that this device never kept there, and what it did keep is`);
  }

  { // copies
    const dir = tmp(), c = fileCopies(dir, PW), copy = (n: number) => ({ meta: { generation: n } as any, value: { n: BigInt(n) } });
    assert.equal(await c.get('k'), null); await c.put('k', copy(1)); await c.put('k', copy(2), copy(1)); assert.deepEqual([(await c.get('k'))!.value, (await c.kept('k'))!.value], [{ n: 2n }, { n: 1n }]);
    await c.put('k', copy(3)); assert.deepEqual((await c.kept('k'))!.value, { n: 1n }, 'undefined leaves what is kept'); await c.put('k', copy(4), null); assert.equal(await c.kept('k'), null, 'null drops it'); assert.deepEqual((await c.get('k'))!.value, { n: 4n });
    { // the disk does not give the old file for a moment: nothing is written over it, or the value that was kept would be gone without a word. Read, and damaged: there is nothing to keep
      const before = fs.readdirSync(dir); await c.put('held', copy(2), copy(1)); const name = fs.readdirSync(dir).find((x) => x.endsWith('.copy') && !before.includes(x))!, f = path.join(dir, name), away = path.join(dir, 'away'); fs.renameSync(f, away); fs.symlinkSync(name, f); // (a name that leads to itself: ELOOP)
      await assert.rejects(c.put('held', copy(3)), /ELOOP/); fs.rmSync(f); fs.renameSync(away, f); assert.deepEqual([(await c.get('held'))!.value, (await c.kept('held'))!.value], [{ n: 2n }, { n: 1n }]); await c.put('held', copy(3)); assert.deepEqual([(await c.get('held'))!.value, (await c.kept('held'))!.value], [{ n: 3n }, { n: 1n }]);
      fs.writeFileSync(f, 'junk'); await assert.rejects(c.get('held')); await c.put('held', copy(4)); assert.deepEqual([(await c.get('held'))!.value, await c.kept('held')], [{ n: 4n }, null]); fs.rmSync(f);
    }
    const again = fileCopies(dir, PW); assert.deepEqual((await again.get('k'))!.value, { n: 4n }); await assert.rejects(fileCopies(dir, `${PW}2`).ready(), WrongPasswordError);
    const all = fs.readdirSync(dir), f = all.find((x) => x.endsWith('.copy'))!; assert.deepEqual(all.filter((x) => x.endsWith('.tmp')), []); assert.ok(!/generation|value/.test(fs.readFileSync(path.join(dir, f), 'utf8')), 'not sealed');
    fs.copyFileSync(path.join(dir, f), path.join(dir, `${'0'.repeat(f.length - 5)}.copy`)); await c.put('k2', copy(9)); const f2 = fs.readdirSync(dir).find((x) => x.endsWith('.copy') && x !== f && !x.startsWith('0000'))!; fs.copyFileSync(path.join(dir, f), path.join(dir, f2)); await assert.rejects(c.get('k2'), /own name/, 'a file under another name is not taken for this key\'s');
    ok('I223 copies: value and kept value in one sealed file, the kept one left, replaced or dropped; another password says so; a file under another name is refused');
  }

  { // a vault made by hand (F10)
    const said: string[] = [], on = (e: any) => { if (e.code === 'CALL_GUARD_ONE_COPY') said.push(e.message); }, was = process.listeners('warning'); process.removeAllListeners('warning'); process.on('warning', on);
    const make = async (more: object) => { const dir = tmp(), v = await createVault({ name: path.join(dir, 'level'), accountId: 'a', password: () => PW, networkId: 'undeployed', chain: { network: async () => null } as any, locks: memoryLocks(), signingKeyDelegate: null, levelFactory: (n: string) => new Level(n) as any, ...more } as any); assert.ok(v); await new Promise((r) => setTimeout(r, 20)); };
    await make({ copies: fileCopies(tmp(), PW) }); assert.equal(said.length, 0); await make({}); await make({}); assert.equal(said.length, 1); assert.match(said[0], /power cut.*fileCopies\(/); process.off('warning', on); for (const w of was) process.on('warning', w as any);
    ok('I223 a vault without copies says once that a power cut can take the last writes, and what to give; with copies it says nothing');
  }

  { // Level
    const dir = path.join(tmp(), 'level'); await crowd('level', dir, ['a', 'b', 'c']);
    const db = levelIn(dir, fileLocks(`${dir}-locks`)); await db.open(); assert.equal((await db.keys().all()).length, 180, 'a write is missing'); await db.close();
    const other = new Level(dir); await other.open(); setTimeout(() => void other.close(), 150); const t = performance.now(), mine = levelIn(dir, fileLocks(`${dir}-locks`)); await mine.open(); assert.ok(performance.now() - t > 100); await mine.close(); // somebody without these locks
    const held = new Level(dir); await held.open(); const no = levelIn(dir, fileLocks(`${dir}-locks`), 200); await assert.rejects(no.open(), (e: any) => e.cause?.code === 'LEVEL_LOCKED'); await held.close(); await mine.open(); await mine.close();
    // two of one process: a second open there would, on POSIX, let go of the lock the first one has, and a third process could come in
    const one = levelIn(dir, fileLocks(`${dir}-locks`)), two = levelIn(dir, fileLocks(`${dir}-locks`)); await one.open(); const second = two.open(); await new Promise((r) => setTimeout(r, 100));
    const [code] = await crowd('peek', dir, ['x']); assert.equal(code, 'LEVEL_LOCKED', 'another process opened a folder that is open here'); await one.close(); await second; await two.close();
    ok('I223 Level: three processes open, write and close one folder at once: no error, nothing missing; somebody who does not know these locks is waited for');
  }

  { // the backup folder (I224, I290): the same store as the folder a person picks in a browser
    const dir = tmp(), s = folderStore(dir), by = 'a'; assert.equal(await s.get(ID, { by }), null); assert.deepEqual(await s.put(ID, BOX(0), { ifVersion: 'x', by }), { ok: false, conflict: true });
    const a: any = await s.put(ID, BOX(1), { ifVersion: null, by }); assert.ok(a.ok); assert.deepEqual(await s.get(ID, { by }), { text: BOX(1), beside: [], version: a.version }); assert.equal((await s.put(ID, BOX(2), { ifVersion: null, by })).ok, false); assert.deepEqual(fs.readdirSync(dir), [`${ID}-a.cgbackup`]);
    const b: any = await s.put(ID, BOX(2), { ifVersion: a.version, by }); assert.ok(b.ok && b.version !== a.version); assert.equal((await s.put(ID, BOX(3), { ifVersion: a.version, by })).ok, false); assert.equal((await s.get(ID, { by }))!.text, BOX(2)); assert.equal(fs.readdirSync(dir).length, 1);
    // another device, the copy that a program made, one that is no file, one that is written now, one of another code
    for (const [name, text] of [[`${ID}-a (1).cgbackup`, BOX(1)], [`.${ID}-a.cgbackup`, 'x'], [`${ID}-a.cgbackup.1.tmp`, 'x'], [`${'b'.repeat(52)}-a.cgbackup`, 'x']]) fs.writeFileSync(path.join(dir, name), text); fs.mkdirSync(path.join(dir, `${ID}-d.cgbackup`));
    assert.equal((await s.put(ID, BOX(3), { ifVersion: b.version, by })).ok, false, 'something came beside it'); const now = (await s.get(ID, { by: 'b' }))!; assert.deepEqual([now.text, now.beside!.map((x) => x.name)], ['', [`${ID}-a (1).cgbackup`, `${ID}-a.cgbackup`]]); assert.ok((await s.put(ID, BOX(4), { ifVersion: now.version, by: 'b' })).ok); assert.equal((await s.get(ID, { by }))!.text, BOX(2), "the other one's is what it was");
    assert.deepEqual(await s.delete!(ID, { ifVersion: b.version, by }), { ok: false, conflict: true }); assert.deepEqual(await s.delete!(ID, { ifVersion: (await s.get(ID, { by }))!.version, by }), { ok: true }); assert.deepEqual((await s.get(ID, { by }))!.beside!.map((x) => x.name), [`${ID}-a (1).cgbackup`, `${ID}-b.cgbackup`]);
    ok('I224, I290 a folder as backupStore: each device has a file of its own, only over what it has read, and it sees those of the others and the copies of them');
  }
  {
    const dir = tmp(), last = await crowd('store', dir, ['a', 'b', 'c']); for (const [i, by] of ['a', 'b', 'c'].entries()) { assert.equal((await folderStore(dir).get(ID, { by }))!.text, last[i], 'told that it went in, and it is not there'); assert.match(last[i], new RegExp(`"${by}`)); } assert.equal(fs.readdirSync(dir).length, 3);
    ok('I290 three devices write into it as fast as they can: none finds or leaves anything but its own in its file');
  }

  { // two computers, a folder each, and a program between them that brings every file there and back (of two with one name the later one)
    const X = tmp(), Y = tmp(), bring = (from: string, to: string) => { for (const f of fs.readdirSync(from).reverse()) { const [a, b] = [from, to].map((d) => path.join(d, f)), t = fs.statSync(a); if (!fs.existsSync(b) || fs.statSync(b).mtimeMs < t.mtimeMs) { fs.copyFileSync(a, b); fs.utimesSync(b, t.atime, t.mtime); } } }, all = () => [X, Y].map((d) => fs.readdirSync(d).map((f) => fs.readFileSync(path.join(d, f), 'utf8')));
    const x = folderStore(X), y = folderStore(Y), put = async (s: typeof x, by: string, text: string) => assert.ok((await s.put(ID, text, { ifVersion: (await s.get(ID, { by }))?.version ?? null, by })).ok);
    await put(x, 'a', BOX('a1')); bring(X, Y); for (const n of [2, 3, 4]) { await put(x, 'a', BOX(`a${n}`)); await put(y, 'b', BOX(`b${n}`)); for (const [f, t] of [[X, Y], [Y, X], [X, Y]]) bring(f, t); for (const d of all()) for (const w of ['a', 'b']) assert.ok(d.includes(BOX(`${w}${n}`)), `${w}${n}, which was told to be there, is gone`); }
    ok('I290 two computers, a folder each, both write before the program between them brought anything: the newest of each is in both folders');
  }

  { // what is said to be written is on the disk: file first, then its name
    const dir = tmp(), log: string[] = [], at = new Map<number, string>(), real = { openSync: fs.openSync, fsyncSync: fs.fsyncSync, renameSync: fs.renameSync }; const c = fileCopies(dir, PW), s = folderStore(dir); await c.ready();
    (fs as any).openSync = (p: string, ...r: any[]) => { const fd = (real.openSync as any)(p, ...r); at.set(fd, p === dir ? 'folder' : p.endsWith('.tmp') ? 'file' : 'other'); return fd; }; (fs as any).fsyncSync = (fd: number) => { log.push(`sync ${at.get(fd)}`); return real.fsyncSync(fd); };
    (fs as any).renameSync = (...a: any[]) => { log.push('name'); return (real.renameSync as any)(...a); }; syncBuiltinESMExports();
    try { await c.put('first', { meta: {} as any, value: 1 }); assert.deepEqual(log.splice(0), ['sync file', 'sync folder', 'sync file', 'name', 'sync folder'], 'the password check comes before the first value'); await c.put('k', { meta: {} as any, value: 1 }); assert.deepEqual(log.splice(0), ['sync file', 'name', 'sync folder']); await s.put(ID, BOX(1), { ifVersion: null }); assert.deepEqual(log.splice(0), ['sync file', 'name', 'sync folder']); } finally { Object.assign(fs, real); syncBuiltinESMExports(); }
    const seen: any[] = [], P: any = Level.prototype, puts = { _put: P._put, _del: P._del, _batch: P._batch }; for (const k of ['_put', '_del', '_batch']) P[k] = function (...a: any[]) { seen.push(a.at(-1).sync); return (puts as any)[k].apply(this, a); };
    try { const db = levelIn(path.join(dir, 'level'), fileLocks(path.join(dir, 'locks'))); await db.open(); const sub = db.sublevel('x', { valueEncoding: 'utf8' }); await sub.put('a', '1'); await sub.del('a'); await sub.batch([{ type: 'put', key: 'b', value: '2' }]); await db.close(); } finally { Object.assign(P, puts); }
    assert.deepEqual(seen, [true, true, true]);
    ok('I223 on the disk before it is said: the copy and the envelope (file, name, folder), and every write of the official store (sync)');
  }
}
