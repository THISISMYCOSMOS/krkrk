// What the Node start path keeps as files (start/files.ts, I223, I224): the copies, the official Level folder shared by processes, and the
// folder for the backups, with its answers to two that write at the same moment.      node test/node.files.unit.ts
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fork } from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Level } from 'level';
import { fileCopies, folderStore, levelIn, WrongPasswordError } from '../start/files.ts';
import { fileLocks } from '../start/filelocks.ts';
import { createVault, memoryLocks } from '../vault/index.ts';

const HERE = fileURLToPath(import.meta.url), tmp = () => fs.mkdtempSync(path.join(tmpdir(), 'cg-files-')), ok = (m: string) => console.log(`ok ${m}`), PW = 'Files-Test-Pass!x9Q';
const BOX = (x: unknown) => JSON.stringify({ format: 'call-guard-backup', v: 2, x }), ID = 'a'.repeat(52);

if (process.argv[2] === 'level') { // opens, writes and closes like the official provider, as fast as it can
  const [, , , dir, tag] = process.argv, locks = fileLocks(`${dir}-locks`);
  for (let i = 0; i < 60; i++) { const db = levelIn(dir, locks); await db.open(); await db.put(`${tag}-${i}`, String(i)); await db.close(); }
  process.send!('done'); process.disconnect?.();
} else if (process.argv[2] === 'peek') { // can it be opened, without any lock of ours?
  const db = new Level(process.argv[3]); process.send!(await db.open().then(() => 'open', (e) => e.cause?.code)); await db.close().catch(() => {}); process.disconnect?.();
} else if (process.argv[2] === 'store') { // writes over what it has just read, and counts what it was told went in
  const [, , , dir, tag] = process.argv, s = folderStore(dir), mine: string[] = [];
  for (let i = 0; i < 150; i++) { const now = await s.get(ID), list = now ? JSON.parse(now.text).x as string[] : []; const r = await s.put(ID, BOX([...list, `${tag}${i}`]), { ifVersion: now?.version ?? null }); if (r.ok) mine.push(`${tag}${i}`); }
  process.send!(mine); process.disconnect?.();
} else await main();

async function main() {
  const crowd = (job: string, dir: string, tags: string[]) => Promise.all(tags.map((t) => new Promise<any>((r, no) => { const k = fork(HERE, [job, dir, t]); k.once('message', r); k.once('exit', (c) => c && no(new Error(`${job} ${t} ended with ${c}`))); })));

  { // copies
    const dir = tmp(), c = fileCopies(dir, PW), copy = (n: number) => ({ meta: { generation: n } as any, value: { n: BigInt(n) } });
    assert.equal(await c.get('k'), null); await c.put('k', copy(1)); await c.put('k', copy(2), copy(1)); assert.deepEqual([(await c.get('k'))!.value, (await c.kept('k'))!.value], [{ n: 2n }, { n: 1n }]);
    await c.put('k', copy(3)); assert.deepEqual((await c.kept('k'))!.value, { n: 1n }, 'undefined leaves what is kept'); await c.put('k', copy(4), null); assert.equal(await c.kept('k'), null, 'null drops it'); assert.deepEqual((await c.get('k'))!.value, { n: 4n });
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

  { // the backup folder
    const dir = tmp(), s = folderStore(dir); assert.equal(await s.get(ID), null); assert.deepEqual(await s.put(ID, BOX(0), { ifVersion: 'x' }), { ok: false, conflict: true });
    const a: any = await s.put(ID, BOX(1), { ifVersion: null }); assert.ok(a.ok); assert.deepEqual(await s.get(ID), { text: BOX(1), version: a.version }); assert.equal((await s.put(ID, BOX(2), { ifVersion: null })).ok, false);
    const b: any = await s.put(ID, BOX(2), { ifVersion: a.version }); assert.ok(b.ok && b.version !== a.version); assert.equal((await s.put(ID, BOX(3), { ifVersion: a.version })).ok, false); assert.equal((await s.get(ID))!.text, BOX(2)); assert.equal(fs.readdirSync(dir).length, 1, 'the older one is taken away');
    assert.deepEqual(await s.delete!(ID, { ifVersion: a.version }), { ok: false, conflict: true }); assert.deepEqual(await s.delete!(ID, { ifVersion: b.version }), { ok: true }); assert.equal(await s.get(ID), null); assert.equal((await s.put(ID, BOX(4), { ifVersion: b.version })).ok, false, 'over one that is gone');
    const c: any = await s.put(ID, BOX(2), { ifVersion: null }); assert.ok(c.ok && c.version !== b.version, 'the same text later is another version'); assert.equal(await s.get('b'.repeat(52)), null);
    fs.writeFileSync(path.join(dir, `${ID}.0000000099.cgbackup`), '{"format":"call-gu'); assert.equal((await s.get(ID))!.text, BOX(2), 'a half written one is not there yet'); const d: any = await s.put(ID, BOX(5), { ifVersion: c.version }); assert.ok(d.ok); assert.equal((await s.get(ID))!.text, BOX(5));
    ok('I224 a folder as backupStore: only over the version that was read, null only where nothing is, a deleted one is gone, a half written one is not there');
  }
  for (const links of [true, false]) { // two devices at the same moment, on a disk with hard links and on one without
    const dir = tmp(), real = fs.linkSync; if (!links) { (fs as any).linkSync = () => { throw Object.assign(new Error('EPERM: operation not permitted, link'), { code: 'EPERM' }); }; syncBuiltinESMExports(); }
    try {
      const said: string[] = links ? (await crowd('store', dir, ['a', 'b', 'c'])).flat() : await (async () => {
        const s = [folderStore(dir), folderStore(dir)], n: string[] = [];
        for (let i = 0; i < 100; i++) { const now = await s[0].get(ID), list = now ? JSON.parse(now.text).x : []; const rs = await Promise.all(s.map((x, k) => x.put(ID, BOX([...list, `${k}${i}`]), { ifVersion: now?.version ?? null }))); assert.equal(rs.filter((r) => r.ok).length, 1); n.push(`${rs.findIndex((r) => r.ok)}${i}`); } return n;
      })();
      const now = JSON.parse((await folderStore(dir).get(ID))!.text).x as string[]; assert.deepEqual(said.filter((x) => !now.includes(x)), [], 'told that it went in, and it is not there'); assert.ok(said.length > 50, `${said.length} ${now.length}`); assert.equal(fs.readdirSync(dir).filter((f) => !f.endsWith('.tmp')).length, 1);
    } finally { (fs as any).linkSync = real; syncBuiltinESMExports(); }
  }
  ok('I224 three processes write into it as fast as they can: each write that was said to be in is in, none over another; also without hard links');

  { // what is said to be written is on the disk: file first, then its name
    const dir = tmp(), log: string[] = [], at = new Map<number, string>(), real = { openSync: fs.openSync, fsyncSync: fs.fsyncSync, renameSync: fs.renameSync, linkSync: fs.linkSync }; const c = fileCopies(dir, PW), s = folderStore(dir); await c.ready();
    (fs as any).openSync = (p: string, ...r: any[]) => { const fd = (real.openSync as any)(p, ...r); at.set(fd, p === dir ? 'folder' : p.endsWith('.tmp') ? 'file' : 'other'); return fd; }; (fs as any).fsyncSync = (fd: number) => { log.push(`sync ${at.get(fd)}`); return real.fsyncSync(fd); };
    (fs as any).renameSync = (...a: any[]) => { log.push('name'); return (real.renameSync as any)(...a); }; (fs as any).linkSync = (...a: any[]) => { log.push('name'); return (real.linkSync as any)(...a); }; syncBuiltinESMExports();
    try { await c.put('k', { meta: {} as any, value: 1 }); assert.deepEqual(log.splice(0), ['sync file', 'name', 'sync folder']); await s.put(ID, BOX(1), { ifVersion: null }); assert.deepEqual(log.splice(0), ['sync file', 'name', 'sync folder']); } finally { Object.assign(fs, real); syncBuiltinESMExports(); }
    const seen: any[] = [], P: any = Level.prototype, puts = { _put: P._put, _del: P._del, _batch: P._batch }; for (const k of ['_put', '_del', '_batch']) P[k] = function (...a: any[]) { seen.push(a.at(-1).sync); return (puts as any)[k].apply(this, a); };
    try { const db = levelIn(path.join(dir, 'level'), fileLocks(path.join(dir, 'locks'))); await db.open(); const sub = db.sublevel('x', { valueEncoding: 'utf8' }); await sub.put('a', '1'); await sub.del('a'); await sub.batch([{ type: 'put', key: 'b', value: '2' }]); await db.close(); } finally { Object.assign(P, puts); }
    assert.deepEqual(seen, [true, true, true]);
    ok('I223 on the disk before it is said: the copy and the envelope (file, name, folder), and every write of the official store (sync)');
  }
}
