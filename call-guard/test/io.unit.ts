// I332-I338, each by itself: what one failed or short read or write does to the piece that asked for it. (All of them, at every place of every press: test/faultsweep.unit.ts.)
//   node test/io.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { MemoryLevel } from 'memory-level';
import { FileJournalStore, InflightRegistry, keyOf } from '../src/index.ts';
import { memoryCopies } from '../start/copies.ts';
import { listAll } from '../src/core/again.ts';
import { locksIn } from '../start/filelocks.ts';
import { createVault, memoryLocks, type CopyStore } from '../vault/index.ts';
import { ACTS, expire, wait } from './situations.fixture.ts';
import { X } from './situations.x.ts';
import { tempDir } from './tmp.ts';
import { check, summary } from './vault.helpers.ts';

const EIO = (what = 'read') => Object.assign(new Error(`EIO: i/o error, ${what}`), { code: 'EIO', syscall: what }), F = fs as any;
/** While fn runs, file call `name` is `by(the real one)`. */
const with_ = async <T>(name: string, by: (real: any) => any, fn: () => Promise<T>): Promise<T> => { const real = F[name]; F[name] = by(real); syncBuiltinESMExports(); try { return await fn(); } finally { F[name] = real; syncBuiltinESMExports(); } };
const entry = (n: number) => ({ key: keyOf('c', 'me'), id: 'x1', contractAddress: 'c', privateStateId: 'me', circuitId: 'vote', phase: 'built' as const, owner: { pid: 1, host: 'h', run: 'r' }, prevHash: 'h', nextPrivateState: { n }, createdAt: 'now', updatedAt: 'now' });

await check('I332: a disk that takes a part of what it is given: the journal, the list of coins in use and a lock are written whole', async () => {
  const dir = tempDir('io-'), reg = path.join(dir, 'coins.json'), real = fs.writeSync;
  await with_('writeSync', () => (fd: number, b: any, off = 0) => { const x = typeof b === 'string' ? Buffer.from(b) : b; return real(fd, x, off, Math.min(7, x.length - off)); }, async () => {
    const s = new FileJournalStore(dir, 'correct horse battery'); assert.equal(await s.create(entry(1)), true); assert.deepEqual((await s.get(entry(1).key))?.nextPrivateState, { n: 1 }); await s.put(entry(2)); assert.deepEqual((await s.get(entry(1).key))?.nextPrivateState, { n: 2 });
    await new InflightRegistry(reg).claim({ label: 'a', pid: 1, at: 1, ttl: Date.now() + 1e6, zswap: ['c'], dust: [] }); assert.equal(JSON.parse(fs.readFileSync(reg, 'utf8')).length, 1);
  });
});
await check('I332: a disk that takes a part and then nothing more: the write fails, and what was there is there', async () => {
  const dir = tempDir('io-'), s = new FileJournalStore(dir, 'correct horse battery'), real = fs.writeSync; await s.create(entry(1)); let n = 0;
  await with_('writeSync', () => (fd: number, b: any, off = 0) => { if (n++) throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' }); const x = typeof b === 'string' ? Buffer.from(b) : b; return real(fd, x, off, 7); }, async () => { await assert.rejects(s.put(entry(2)), /ENOSPC/); });
  n = 0; await with_('writeSync', () => () => (n++, 0), async () => { await assert.rejects(s.put(entry(2)), /ENOSPC/); assert.equal(n, 1, 'not asked for ever'); });
  assert.deepEqual((await s.get(entry(1).key))?.nextPrivateState, { n: 1 }); assert.deepEqual(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp')), [], 'the half of it is gone');
});
await check('I334: a file of the journal that cannot be read now is marked so, one that is damaged is not', async () => {
  const dir = tempDir('io-'), s = new FileJournalStore(dir, 'correct horse battery'); await s.create(entry(1));
  for (const code of ['EIO', 'EACCES', 'EMFILE']) { const l = await with_('readFileSync', (real) => (f: any, ...a: any[]) => { if (String(f).endsWith('.entry')) throw Object.assign(EIO(), { code }); return real(f, ...a); }, () => s.list()); assert.deepEqual([l.entries.length, l.unreadable.length, l.unreadable[0].retry], [0, 1, true], code); }
  assert.equal((await s.list()).entries.length, 1); fs.writeFileSync(path.join(dir, fs.readdirSync(dir).find((f) => f.endsWith('.entry'))!), 'half'); const l = await s.list(); assert.deepEqual([l.unreadable.length, !!l.unreadable[0].retry], [1, false]);
});
await check('I334: whoever concludes something from an entry that is not there gets the whole list or an error, and one failed read is asked again', async () => {
  const dir = tempDir('io-'), s = new FileJournalStore(dir, 'correct horse battery'); await s.create(entry(1));
  const failing = (times: number) => with_('readFileSync', (real) => (f: any, ...a: any[]) => { if (String(f).endsWith('.entry') && times-- > 0) throw EIO(); return real(f, ...a); }, () => listAll(s).then((l) => l.entries.length, (e) => e.name));
  assert.equal(await failing(1), 1); assert.equal(await failing(99), 'JournalNotReadError');
});
await check('I338: an entry was made and an error came back all the same (a folder on another machine): it is made, and not an entry that nobody knows of', async () => {
  const s = new FileJournalStore(tempDir('io-'), 'correct horse battery'); assert.equal(await with_('linkSync', (real) => (...a: any[]) => { real(...a); throw EIO('link'); }, () => s.create(entry(1))), true); assert.equal((await s.list()).entries.length, 1);
});
await check('I332: the list of coins in use cannot be read: nobody is told that a coin is free, and the claims of the others stay in it', async () => {
  const file = path.join(tempDir('io-'), 'coins.json'), reg = new InflightRegistry(file), rec = (label: string) => ({ label, pid: 1, at: Date.now(), ttl: Date.now() + 1e6, zswap: ['one coin'], dust: [] }); await reg.claim(rec('a'));
  await with_('readFileSync', (real) => (f: any, ...a: any[]) => { if (String(f) === file) throw EIO(); return real(f, ...a); }, async () => { await assert.rejects(reg.claim(rec('b')), /EIO/); await assert.rejects(reg.release('b'), /EIO/); });
  assert.equal((await reg.claim(rec('b')))[0]?.other.label, 'a');
});

// ---------------------------------------------------------------- the vault and its second place
const A = 'ab'.repeat(32), ID = 'me', disk = () => new Map<string, string>(); type Rows = [string, string][];
async function open(level: Rows, copies: CopyStore) {
  const db = new MemoryLevel<string, string>(); for (const [k, v] of level) await db.put(k, v);
  const v = await createVault({ name: 'd', accountId: 'acct', password: () => 'Copies-Unit-Pw-2026!x', networkId: 'undeployed', signingKeys: 'include', locks: memoryLocks(), levelFactory: () => db as any, chain: { genesis: async () => '11'.repeat(32), observe: async () => { throw new Error('not used'); } } as any, copies, onEvent: () => {} });
  return { v, db: db as any, save: async () => { await db.open(); return await db.iterator().all() as Rows; } };
}
/** The second place gives no answer so many times for each name, once the vault is open. */
let on = false; const deaf = (m: Map<string, string>, times: number): CopyStore => { const real = memoryCopies(m), n = new Map<string, number>(); return { ...real, get: async (k) => { if (!on) return real.get(k); const i = n.get(k) ?? 0; n.set(k, i + 1); if (i < times) throw EIO(); return real.get(k); } }; };
await check('I333: after a power cut the second place gives no answer: a record is not the older one, and no write goes on top of the older one', async () => {
  const m = disk(), p = await open([], memoryCopies(m)); await p.v.record<any>('backup', () => ({ n: 1 })); const old = await p.save(); await p.v.record<any>('backup', () => ({ n: 2 }));
  { on = false; const q = await open(old, deaf(new Map(m), 1)); on = true; assert.deepEqual(await q.v.record<any>('backup'), { n: 2 }, 'asked again at once'); }
  { on = false; const q = await open(old, deaf(new Map(m), 3)); on = true; await assert.rejects(q.v.record<any>('backup')); assert.deepEqual(await q.v.record<any>('backup', (k) => ({ ...k, more: 1 })), { n: 2, more: 1 }); assert.deepEqual(await q.v.record<any>('backup'), { n: 2, more: 1 }); }
});
await check('I333: and an update that is the first to ask does not write on top of the older value', async () => {
  for (const times of [1, 3]) {
    const m = disk(), p = await open([], memoryCopies(m)); await p.v.create(A, ID, { log: ['a'] }); const old = await p.save(); await p.v.update<any>(A, ID, (s) => ({ log: [...s.log, 'b'] }));
    on = false; const q = await open(old, deaf(m, times)); on = true; const add = () => q.v.update<any>(A, ID, (s) => ({ log: [...s.log, 'c'] })); if (times === 3) await assert.rejects(add()); await add(); assert.deepEqual(await q.v.forContract(A).get(ID), { log: ['a', 'b', 'c'] }, `${times}`);
  }
});
await check('I337: what the app gave to set(), create(), update() and setSigningKey() is kept as it was then, whatever it does with the object meanwhile', async () => {
  for (const what of ['state', 'key', 'create', 'update'] as const) for (let at = 0, steps = 1; at < steps; at++) {
    const m = disk(), p = await open([], memoryCopies(m)); if (what === 'state' || what === 'update') { await p.v.create(A, ID, { n: 0 }); await p.v.forContract(A).get(ID); }
    const given: any = what !== 'key' ? { n: 1 } : { tag: 'schnorr', value: '11'.repeat(32) }; let i = 0; const hit = () => { if (i++ === at) { if (what !== 'key') given.n = 2; else given.value = '22'.repeat(32); } };
    const real = { _get: p.db._get, _put: p.db._put, _batch: p.db._batch } as any; for (const k of Object.keys(real)) p.db[k] = async (...a: any[]) => { hit(); return real[k].apply(p.db, a); };
    await (what === 'state' ? p.v.forContract(A).set(ID, given) : what === 'create' ? p.v.create(A, ID, given) : what === 'update' ? p.v.update(A, ID, () => { given.n = 1; return given; }) : p.v.setSigningKey(A as any, given)); Object.assign(p.db, real); steps = i;
    const q = await open(await p.save(), memoryCopies(m)); if (what !== 'key') assert.deepEqual(await q.v.open(A, ID), { n: 1 }, `changed at step ${at}`); else assert.equal((await q.v.getSigningKey(A as any) as any)?.value, '11'.repeat(32), `changed at step ${at}`);
  }
});

// ---------------------------------------------------------------- the locks of the Node start path
/** (A .tmp is a leftover under a name of its own: nobody reads it.) */
const files = (dir: string) => fs.readdirSync(path.join(dir, 'q')).filter((f) => !f.endsWith('.tmp'));
await check('I416: a file is made and an error comes back all the same: no half made name stays, one that does holds nobody up, and one of long ago goes at the next start', async () => {
  const dir = tempDir('io-'), q = path.join(dir, 'q'), run = 'a'.repeat(32), who = { me: async () => run, isGone: async () => false }, locks = locksIn(dir, who), got = () => locks.request('x', {}, async () => 'in'), tmps = () => fs.readdirSync(q).filter((f) => f.endsWith('.tmp')); await got();
  let n = 0; await with_('openSync', (real) => (f: any, ...a: any[]) => { const fd = real(f, ...a); if (String(f).endsWith('.tmp') && !n++) { fs.closeSync(fd); throw EIO('open'); } return fd; }, async () => { await got().catch(() => {}); }); assert.ok(n > 0); assert.deepEqual(tmps(), []);
  const lock = createHash('sha256').update('x').digest('hex').slice(0, 32), name = (i: number) => path.join(q, `${lock}.${String(1e12 - i).padStart(14, '0')}.exclusive.${run}.${'b'.repeat(32)}.${i}.tmp`); for (const i of [1, 2]) fs.writeFileSync(name(i), '{}'); assert.equal(await Promise.race([got(), wait(3_000).then(() => 'waits')]), 'in');
  const t = new Date(Date.now() - 2 * 86_400_000); fs.utimesSync(name(1), t, t); locksIn(dir, who); assert.deepEqual(tmps(), [path.basename(name(2))]);
});
await check('I338: the folder of the locks is away while one is let go: its file is taken away when the folder is back, and the next one gets the lock', async () => {
  const dir = path.join(tempDir('io-'), 'locks'), away = `${dir}-away`, l = locksIn(dir, { me: async () => '1'.repeat(32), isGone: async () => false });
  await l.request('a', { mode: 'exclusive' }, async () => { fs.renameSync(dir, away); }); fs.renameSync(away, dir); assert.equal(files(dir).length, 1); await wait(600); assert.deepEqual(files(dir), []);
  const other = locksIn(dir, { me: async () => '2'.repeat(32), isGone: async () => false }); assert.equal(await other.request('a', { mode: 'exclusive', ifAvailable: true }, async (x) => !!x), true);
});
await check('I338: files cannot be taken away for a while: this thread does not wait for its own, whoever asks hears of it in a moment, and afterwards nothing is left', async () => {
  const dir = path.join(tempDir('io-'), 'locks'), l = locksIn(dir, { me: async () => '1'.repeat(32), isGone: async () => false });
  const no = () => () => { throw EIO('unlink'); }; await with_('unlinkSync', no, () => with_('rmSync', no, async () => {
    const got: string[] = []; for (let i = 0; i < 3; i++) got.push(await Promise.race([l.request('a', { mode: 'exclusive' }, async () => 'had it').catch((e) => e.code), wait(10_000).then(() => 'no answer')])); assert.ok(!got.includes('no answer'), got.join()); assert.ok(files(dir).length > 0);
  }));
  await wait(600); assert.deepEqual(files(dir), []); assert.equal(await l.request('a', { mode: 'exclusive' }, async () => 'had it'), 'had it');
});

await check('I338: only its place in line cannot be taken away: the next request of this thread does not wait behind it', async () => {
  const dir = path.join(tempDir('io-'), 'locks'), l = locksIn(dir, { me: async () => '1'.repeat(32), isGone: async () => false });
  await with_('unlinkSync', (real) => (f: any) => { if (/\.exclusive\./.test(String(f))) throw EIO('unlink'); return real(f); }, async () => { for (let i = 0; i < 2; i++) assert.equal(await Promise.race([l.request('a', { mode: 'exclusive' }, async () => 'had it'), wait(10_000).then(() => 'no answer')]), 'had it'); });
});
await check('I338: the short lock cannot be taken away, and the next try cannot even be made: the first one is still taken away afterwards', async () => {
  const dir = path.join(tempDir('io-'), 'locks'), l = locksIn(dir, { me: async () => '1'.repeat(32), isGone: async () => false }), no = () => () => { throw EIO('unlink'); };
  await with_('unlinkSync', (real) => (f: any) => { if (String(f).endsWith('.gate')) throw EIO('unlink'); return real(f); }, () => l.request('a', { mode: 'exclusive' }, async () => {}));
  await with_('existsSync', (real) => (f: any) => (String(f).endsWith('.gate') ? false : real(f)), () => with_('unlinkSync', no, () => with_('linkSync', no, async () => { await assert.rejects(l.request('a', { mode: 'exclusive' }, async () => {}), /EIO/); })));
  await wait(600); assert.deepEqual(files(dir), []);
});

// ---------------------------------------------------------------- the news of a payment
await check('I336: a payment never got onto the chain, and the store cannot be read as that is looked at: it is told when it can be', async () => {
  for (const kept of [true, false]) for (let n = 0; n < 60; n++) { // kept: the news is there already, and is looked at; else it is made as the store fails
    const x = new X(ACTS.find((a) => a.row === 'pay')!, { say() {}, also() {}, limit() {}, hits: 0 } as any), { w } = x, news = (rs: any[]) => rs.some((r) => r.payment && r.outcome === 'dropped');
    await x.start(); w.later(); await x.press(); await wait(10); const late = () => expire(w.io, 3_600_000 + 5_000); if (kept) late(); x.p = await w.again(x.p, { timing: x.a.timing }); await x.p.s.recover(); if (!kept) late();
    const l = x.p.d.level as any, g = l._get; let i = 0, hit = false, row = '', since = 0; l._get = async (...a: any[]) => { if (i++ === n) { hit = true; row = String(a[0]); since = performance.now(); } if (hit && String(a[0]) === row && performance.now() - since < 130) throw EIO(); return g.apply(l, a); };
    await x.p.s.recover(); let heard = false; /* (what was said while it failed may not have been seen: nobody has acknowledged it) */ l._get = g; for (let j = 0; j < 2; j++) { await wait(5); heard ||= news(await x.p.s.recover()); } const q = await w.again(x.p, { timing: x.a.timing }); heard ||= news([...q.s.recovered, ...await q.s.recover()]); w.stop();
    if (!hit) break; assert.ok(heard, `the row of read ${n} (${row}) did not answer for a moment, and nobody heard of it`);
  }
});
summary('one read or write that failed'); process.exit(process.exitCode ?? 0);
