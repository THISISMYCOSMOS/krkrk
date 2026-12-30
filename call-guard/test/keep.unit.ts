// (and I591 a salt that is none, I592 one read that failed, I593 a clock that was set back, I594 an entry without an owner: docs/fixes/s1.md, t1.md)
// What says that something is over, or there: a worker that ended (I580), a lock from before "the last boot" (I581), a refused request that landed and is gone from the journal (I582),
// an envelope of another version (I583), the folder a person picked for the backups that comes back empty (I585). docs/fixes/r1.md
//   node test/keep.unit.ts [part of a name]
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { hostname, uptime } from 'node:os';
import path from 'node:path';
import { unseal } from '../src/core/seal.ts';
import { JournalUnreadableError } from '../src/core/types.ts';
import { createGuardCore } from '../src/guard.ts';
import { FileJournalStore } from '../src/journal/file.ts';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { IndexedDbJournalStore } from '../src/journal/indexeddb.ts';
import { timeOf } from '../src/chain/never.ts';
import { idbCopies } from '../start/copies.ts';
import { nodeLiveness, ownerAlive, ownerState, thisOwner } from '../src/lock/owner.ts';
import { fileCopies } from '../start/files.ts';
import { autoFolder, folderStore, type AutoRecord } from '../start/autofile.ts';
import { Paper } from './backup-first.fixture.ts';
import { tempDir } from './tmp.ts';

const PW = 'a password of this test'; const only = process.argv[2]; let n = 0; const part = async (name: string, f: () => Promise<void>) => { if (only && !name.includes(only)) return; await f(); n++; console.log(`ok ${name}`); };

await part("I580 a record that names no pid space (undefined, or '' as the locks of the start path write it on macOS and Windows) is read as one of this process's", async () => {
  const { space: _, ...me } = thisOwner(), dead = { ...me, pid: 4_190_000, run: 'x', start: 't1' };
  for (const space of [{}, { space: '' }]) { assert.equal(ownerState({ ...me, ...space }), 'alive'); assert.equal(ownerState({ ...dead, ...space }), 'gone', 'an ended one holds its lock for as long as this process lives'); }
});

await part('I581 a lock from before the last boot is free where its pid space is this one or not known; one of another container is not: uptime() can be that of this container alone', async () => {
  const before = Date.now() - uptime() * 1000 - 60_000, hold = (space: object) => { const dir = tempDir('keep-boot-'); writeFileSync(path.join(dir, 'k.hold'), JSON.stringify({ pid: process.ppid, host: hostname(), run: 'other', start: 'm1', thread: 'w0', at: before, n: 'x', ...space })); return new FileJournalStore(dir, 'Keep-unit-Passw0rd', { holdStaleMs: 2 ** 40 }).hold('k'); };
  const free = await hold({}); assert.ok(free, 'one of a version before I544'); await free(); if (thisOwner().space) { const its = await hold({ space: thisOwner().space }); assert.ok(its); await its(); }
  assert.equal(await hold({ space: 'pid:[1]' }), null, 'the live hold of another container was broken');
});

// ---- I582: A is refused, and B goes past it from the same stored state. relayed: A gets into a block all the same
function world(relayed: boolean) {
  const w = {
    mono: 5_000, wall: 1_800_000_000_000, state: { total: 0n } as any, seenAt: new Map<string, number>(), refuse: true, later: Infinity, waitMs: 5, builds: 0, sent: [] as string[], j: new MemoryJournalStore(), wallet: undefined as Promise<void> | undefined, 
    pass(ms: number) { w.mono += ms; w.wall += ms; },
    clock: { mono: () => w.mono, wall: () => w.wall, sleep: async (ms: number) => { w.pass(ms); await new Promise((r) => setImmediate(r)); } },
    guard() {
      const g = createGuardCore({
        privateStateProvider: { get: async () => w.state, set: async (_k: string, x: any) => { w.state = x; } },
        midnightProvider: { submitTx: async (f: any) => { w.sent.push(f.id); w.seenAt.set(f.id, w.mono + (!w.refuse ? w.later : relayed ? 40_000 : Infinity)); if (!w.refuse) { await w.wallet; return f.id; } throw Object.assign(new Error('User rejected the transaction'), { type: 'DAppConnectorAPIError', code: 'Rejected' }); } },
      } as any, {
        journal: w.j, liveness: nodeLiveness(), waitMs: w.waitMs, pollMs: 1_000, clock: w.clock,
        chain: { genesis: async () => 'g', observe: async (ids: string[]) => { const id = ids.find((i) => (w.seenAt.get(i) ?? Infinity) <= w.mono); return { time: new Date(w.wall), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; } },
        sdk: { createUnprovenCallTx: async () => { const id = `ab${(2 + w.builds++).toString(16).padStart(2, '0')}`; return { private: { nextPrivateState: { total: w.state.total + 1n }, unprovenTx: { id, ttl: w.wall + (w.refuse ? 600_000 : 6_000_000) } } }; }, submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) },
      } as any);
      return { ...g, press: () => g.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'pay' } as any).then((v: any) => ({ v, e: undefined as any }), (e: any) => ({ v: undefined, e })) };
    },
    async both() { const a = await w.guard().press(); assert.equal(a.e?.constructor.name, 'WalletRefusedError', String(a.e)); w.refuse = false; await w.guard().press(); assert.equal(w.sent.length, 2, 'B did not go'); return w.sent; },
    entries: async () => (await w.j.list()).entries,
  };
  return w;
}
const says = (rs: any[]) => rs.map((r) => `${r.outcome} ${r.reason ?? ''}`.trim());
await part('I582 the refused one landed, a person decided about it, and then the other one lands, heard of by a page that knows nothing of it: both landed, and that is said', async () => {
  const w = world(true), [, B] = await w.both(); w.pass(15_000); const [a] = (await w.guard().reconcile()).filter((r: any) => r.reason === 'double-landing') as any[]; assert.ok(a); await w.guard().resolve(a.key, 'store', { id: a.entry.id, storedHash: a.storedHash });
  w.seenAt.set(B, w.mono); w.pass(1_000); assert.deepEqual(says(await w.guard().reconcile()), ['conflict double-landing'], 'two are on the chain, and nobody is told');
});
await part('I582 the refused one can no longer land: it is taken off the list of the one that went past it before its entry goes, and that one is told as done', async () => {
  const w = world(false), [, B] = await w.both(); w.pass(800_000); assert.ok(says(await w.guard().reconcile()).some((x) => x.startsWith('dropped'))); const left = await w.entries(); assert.equal(left.length, 1); assert.deepEqual(left[0].passedRefused ?? [], []);
  w.state = { total: 1n }; w.seenAt.set(B, w.mono); w.pass(1_000); assert.deepEqual(says(await w.guard().reconcile()), ['stored landed-untold']); // (the page died right after saving it)
});
await part('I582 that write fails: the refused one stays in the journal and the next look does both', async () => {
  const w = world(false); await w.both(); w.pass(800_000); const put = w.j.put.bind(w.j); let no = 0; w.j.put = async (e: any) => { if (e.passedRefused && no++ === 0) throw new Error('the disk said no'); return put(e); };
  await w.guard().reconcile(); assert.equal(no, 1, 'nothing was written'); assert.equal((await w.entries()).length, 2, 'it is gone, and still on the list'); await w.guard().reconcile(); const left = await w.entries(); assert.equal(left.length, 1); assert.deepEqual(left[0].passedRefused, []);
});
await part('I582 it is taken off while the page of the other one waits for the chain: what that page writes later does not put it back', async () => {
  for (const when of ['before the wallet answers', 'after it']) {
  let answer = () => {}; const w = world(false), a = await w.guard().press(); assert.ok(a.e); w.refuse = false; w.waitMs = 5_000_000; if (when !== 'after it') w.wallet = new Promise((r) => { answer = r; }); const pressed = w.guard().press(); while (w.sent.length < 2 || !(await w.entries()).some((e) => e.phase === (when === 'after it' ? 'submitted' : 'submitting') && !e.refused)) await new Promise((r) => setTimeout(r, 5));
  w.pass(800_000); w.waitMs = 5; await w.guard().reconcile({ wait: false }); const its = await w.entries(); assert.equal(its.length, 1); assert.deepEqual(its[0].passedRefused, []); if (when !== 'after it') { answer(); while (!(await w.entries()).some((e) => e.phase === 'submitted')) await new Promise((r) => setTimeout(r, 5)); assert.deepEqual((await w.entries())[0].passedRefused, [], 'it is back on the list'); }
  w.state = { total: 1n }; w.seenAt.set(w.sent[1], w.mono); // (saved by another page, say)
  const b = await pressed; assert.equal(b.e, undefined, String(b.e)); assert.equal((await w.entries()).length, 0);
  }
});
await part('I582 an entry that cannot be read is not one that is gone: nothing is decided from it', async () => {
  const w = world(false), [, B] = await w.both(); w.state = { total: 1n }; w.seenAt.set(B, w.mono); w.pass(1_000); const get = w.j.get.bind(w.j); let bad = true; w.j.get = async (k: string) => { if (bad && k.includes('.r.')) throw new Error('EIO'); return get(k); };
  const r = says((await w.guard().reconcile()).filter((x: any) => x.entry?.txIds?.includes(B))); assert.ok(r.every((x) => !/stored|conflict/.test(x)), r.join()); bad = false; assert.equal((await w.entries()).length, 2); assert.ok(says(await w.guard().reconcile()).includes('stored landed-untold'));
});

await part('I592 a read that fails right before a write: nothing is written, and the refused one that another page took off the list does not come back (no false "both landed")', async () => {
  for (let bad = 0; bad < 8; bad++) {
    let answer = () => {}; const w = world(false); await w.guard().press(); w.refuse = false; w.waitMs = 5_000_000; w.wallet = new Promise((r) => { answer = r; }); const pressed = w.guard().press();
    while (w.sent.length < 2 || !(await w.entries()).some((e) => e.phase === 'submitting' && !e.refused)) await new Promise((r) => setTimeout(r, 2));
    w.pass(800_000); w.waitMs = 5; await w.guard().reconcile({ wait: false }); assert.deepEqual((await w.entries()).map((e) => e.passedRefused), [[]]);
    const get = w.j.get.bind(w.j); let no = 0; w.j.get = async (k: string) => { if (no++ === bad) throw new Error('EIO'); return get(k); }; answer(); for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 2)); w.j.get = get;
    assert.ok((await w.entries()).every((e) => !e.passedRefused?.length), `read ${bad}`); w.state = { total: 1n }; w.seenAt.set(w.sent[1], w.mono); w.pass(1_000); if ((await w.entries()).length) assert.deepEqual(says(await w.guard().reconcile()), ['stored landed-untold'], `read ${bad}`); await pressed;
  }
});
await part('I33, I592 the guard has one place where a journal read that failed is no error, and what it gives there is not "none"', async () => {
  const text = readFileSync(new URL('../src/guard.ts', import.meta.url), 'utf8'), read = String.raw`journal\.(?:get|list)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)`;
  const swallowed = [...text.matchAll(new RegExp(`${read}\\)?\\s*\\.catch\\(`, 'g')), ...text.matchAll(new RegExp(`${read};?\\s*\\}\\s*catch[^{]*\\{\\s*(?:\\}|return (?:null|undefined)|\\w+ = (?:null|undefined))`, 'g'))].map((m) => text.slice(text.lastIndexOf('\n', m.index) + 1, m.index).trim());
  assert.deepEqual(swallowed, ['const glance = async (key: string): Promise<JournalEntry | null | undefined> => { try { return await']); assert.match(text, /const glance = .* catch \{ return undefined; \} \};/);
});

const entry = (more: object = {}): any => ({ key: 'ab'.repeat(32), id: 'x1', contractAddress: 'c', privateStateId: 'p', circuitId: 'v', phase: 'built', owner: { pid: 1, host: 'elsewhere', run: 'r' }, prevHash: 'h', nextPrivateState: { n: 1n }, createdAt: 'now', updatedAt: new Date().toISOString(), ...more });
await part('I591 a salt that is no salt (empty, cut, other letters) is as good as none: said for a journal with entries, drawn anew where there are none, and the right password is not called wrong', async () => {
  const said: string[] = [], hear = (w: any) => { if (w.code === 'CALL_GUARD_NO_SALT') said.push(w.message); }; process.on('warning', hear); const heard = async () => { await new Promise((r) => setTimeout(r, 20)); return said.splice(0).length; };
  for (const bad of ['', 'ab', 'z'.repeat(64)]) {
    const dir = tempDir('keep-salt-'), f = path.join(dir, 'salt'); new FileJournalStore(dir, PW); writeFileSync(f, bad); assert.throws(() => FileJournalStore.open(dir, PW, { readOnly: true }), /salt/); await new FileJournalStore(dir, PW).create(entry()); assert.equal(await heard(), 0); assert.match(readFileSync(f, 'utf8'), /^[0-9a-f]{64}$/);
    const good = readFileSync(f, 'utf8'); writeFileSync(f, bad); const s = new FileJournalStore(dir, PW); assert.equal(await heard(), 1, `"${bad}": not said`); assert.equal((await s.list()).unreadable.length, 1); assert.equal(await s.create(entry({ key: 'cd'.repeat(32), id: 'x2' })), true); assert.equal((await new FileJournalStore(dir, PW).list()).entries.length, 1); assert.equal(await heard(), 0);
    if (bad) assert.equal(readFileSync(`${f}.damaged`, 'utf8'), bad, 'what was there is gone'); assert.deepEqual(readdirSync(dir).filter((x) => /brk|tmp/.test(x)), []); writeFileSync(f, good); assert.equal((await new FileJournalStore(dir, PW).get(entry().key))?.id, 'x1', 'the salt put back opens it');
  }
  process.off('warning', hear);
});
await part('I591 second copies whose salt is gone or damaged: that is said, not "another password", nothing is drawn over it, and the salt put back opens them', async () => {
  const copy: any = { meta: { generation: 1 }, value: { n: 1 } };
  for (const bad of [undefined, '', 'ab']) {
    const dir = tempDir('keep-copies-'), f = path.join(dir, 'salt'), harm = () => (bad === undefined ? rmSync(f) : writeFileSync(f, bad)); await fileCopies(dir, PW).ready(); harm(); await fileCopies(dir, PW).put('k', copy); // (nothing kept: a new one)
    const good = readFileSync(f, 'utf8'); harm(); for (let i = 0; i < 2; i++) await assert.rejects(fileCopies(dir, PW).ready(), (e: any) => e.name === 'CopiesSaltError' && /salt/.test(e.message) && !/another password/.test(e.message)); assert.equal(existsSync(f) ? readFileSync(f, 'utf8') : undefined, bad);
    writeFileSync(f, good); assert.deepEqual(await fileCopies(dir, PW).get('k'), copy);
  }
});

await part('I593 "not written for so long" does not hang on a clock that was set back, or on a time that is none: at most that long after it was first seen', async () => {
  const MAX = 30 * 60_000, now = Date.now(), at = (ms: number) => new Date(now + ms).toISOString(), o: any = { pid: 1, host: 'elsewhere', run: globalThis.crypto.randomUUID() };
  for (const [what, time] of [['two hours ahead', at(2 * 3_600_000)], ['no time', 'now'], ['none', undefined]] as const) { const alive = (min: number) => ownerAlive({ ...o, run: `${o.run}${what}` }, time as string, MAX, now + min * 60_000, 5_000 + min * 60_000); assert.deepEqual([0, 29, 31].map(alive), [true, true, false], what); }
  const old = { ...o, run: `${o.run}old` }; assert.equal(ownerAlive(old, at(-29 * 60_000), MAX, now, 0), true); assert.equal(ownerAlive(old, at(-31 * 60_000), MAX, now, 0), false); // as ever
  // one that goes on writes a new time, and is another one then
  assert.equal(ownerAlive({ ...o, run: 'w' }, at(3_600_000), MAX, now, 0), true); assert.equal(ownerAlive({ ...o, run: 'w' }, at(3_601_000), MAX, now, MAX + 1), true);
  const dir = tempDir('keep-clock-'), j = () => new FileJournalStore(dir, PW, { holdStaleMs: 60 }); writeFileSync(path.join(dir, 'k.hold'), JSON.stringify({ pid: 1, host: 'elsewhere', run: 'x', at: now + 3_600_000 })); assert.equal(await j().hold('k'), null); await new Promise((r) => setTimeout(r, 90)); const free = await j().hold('k'); assert.ok(free, 'a hold from before the clock was set back is there for good'); await free();
});
await part('I621 when something was first seen is not forgotten because many others were looked at', async () => {
  const MAX = 30 * 60_000, now = Date.now(), o: any = { pid: 1, host: 'elsewhere', run: globalThis.crypto.randomUUID() }; assert.equal(ownerAlive(o, 'now', MAX, now, 0), true);
  for (let i = 0; i < 12_000; i++) { ownerAlive({ ...o, run: `many ${i}` }, 'now', MAX, now, 1_000); if (i % 1_000 === 0) assert.equal(ownerAlive(o, 'now', MAX, now, 1_000), true); }
  assert.equal(ownerAlive(o, 'now', MAX, now, MAX + 1), false);
});
await part('I622 a salt that is being put back while another process opens the journal is waited for; what is taken away stays, each under its own name', async () => {
  const dir = tempDir('keep-putback-'), f = path.join(dir, 'salt'); await new FileJournalStore(dir, PW).create(entry()); const good = readFileSync(f, 'utf8'); writeFileSync(f, good.slice(0, 20));
  const cp = spawn(process.execPath, ['-e', `setTimeout(() => require('fs').writeFileSync(${JSON.stringify(f)}, ${JSON.stringify(good)}), 300)`]), over = new Promise((r) => cp.on('exit', r)); await new Promise((r) => cp.on('spawn', r));
  assert.equal((await new FileJournalStore(dir, PW).get(entry().key))?.id, 'x1'); await over; assert.equal(readFileSync(f, 'utf8'), good); assert.ok(!existsSync(`${f}.damaged`));
  for (const bad of ['one', 'two']) { writeFileSync(f, bad); new FileJournalStore(dir, PW); } assert.deepEqual([readFileSync(`${f}.damaged`, 'utf8'), readFileSync(`${f}.damaged.2`, 'utf8')], ['one', 'two']);
});
await part('I643 a number of an indexer that is no time is no answer, as one that is no number', async () => {
  for (const t of [8.64e15 + 1, 1e300, -1e300, Infinity, NaN, '5', undefined]) assert.throws(() => timeOf(t, 'block'), /timestamp/, String(t)); assert.deepEqual([timeOf(1_700_000_000, 'x'), timeOf(1_700_000_000_000, 'x'), timeOf(8.64e15, 'x')].map((d) => d.getTime()), [1.7e12, 1.7e12, 8.64e15]);
});
await part('I644, I645 in IndexedDB too: what was in the place of a salt stays, each under its own name; a journal with entries says that its salt is gone, and an entry does not say "wrong password" for it', async () => {
  const said: string[] = [], hear = (w: any) => { if (w.code === 'CALL_GUARD_NO_SALT') said.push(w.message); }; process.on('warning', hear); const heard = async () => { await new Promise((r) => setTimeout(r, 20)); return said.splice(0); };
  await heard(); const meta = <T>(db: string, f: (m: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((ok, bad) => { const r = indexedDB.open(db, 1); r.onerror = () => bad(r.error); r.onsuccess = () => { const t = r.result.transaction('meta', 'readwrite'), q = f(t.objectStore('meta')); t.oncomplete = () => { r.result.close(); ok(q.result); }; }; });
  for (const [db, use] of [['keep-j', () => new IndexedDbJournalStore('keep-j', PW).tag('x')], ['keep-c', () => idbCopies('keep-c', PW).get('x')]] as const) {
    await use(); for (const bad of ['one', 'two', 'three']) { await meta(db, (m) => m.put(bad, 'salt')); await use(); }
    assert.deepEqual(await Promise.all(['salt.damaged', 'salt.damaged.2', 'salt.damaged.3', 'salt.damaged.4'].map((k) => meta(db, (m) => m.get(k)))), ['one', 'two', 'three', undefined], db); assert.match(String(await meta(db, (m) => m.get('salt'))), /^[0-9a-f]{64}$/);
  }
  assert.deepEqual(await heard(), [], 'a journal without entries has nothing to say');
  for (const bad of [undefined, 'ab']) {
    const db = `keep-lost-${bad}`; await new IndexedDbJournalStore(db, PW).create(entry()); const good = await meta(db, (m) => m.get('salt')); await meta(db, (m) => (bad === undefined ? m.delete('salt') : m.put(bad, 'salt')) as IDBRequest<any>);
    const s = new IndexedDbJournalStore(db, PW), e: any = await s.get(entry().key).catch((x) => x), w = await heard(); assert.equal(w.length, 1, `${bad}: not said once`); assert.ok(w[0].includes(db) && /1 entry .*salt .*password may be right/.test(w[0]), w[0]);
    assert.equal(e.name, 'JournalUnreadableError'); for (const m of [e.message, (await s.list()).unreadable[0].error]) { assert.match(m, /salt was gone or damaged/); assert.doesNotMatch(m, /wrong password/); }
    assert.equal(await s.create(entry({ key: 'cd'.repeat(32), id: 'x2' })), true); await meta(db, (m) => m.put(good, 'salt')); assert.equal((await new IndexedDbJournalStore(db, PW).get(entry().key))?.id, 'x1', 'the salt put back opens it'); assert.deepEqual(await heard(), []);
    await assert.rejects(new IndexedDbJournalStore(db, 'another password 1').get(entry().key), /wrong password/);
  }
  const dir = tempDir('keep-lost-'); await new FileJournalStore(dir, PW).create(entry()); rmSync(path.join(dir, 'salt')); await assert.rejects(new FileJournalStore(dir, PW).get(entry().key), (e: any) => /salt was gone or damaged/.test(e.message) && !/wrong password/.test(e.message)); await heard(); process.off('warning', hear);
});
await part('I646 how long a lock was watched is not forgotten because many others were looked at', async () => {
  const j: any = new FileJournalStore(tempDir('keep-watch-'), PW), real = performance.now.bind(performance); let t = 1_000; (performance as any).now = () => t;
  try { assert.equal(j.watched('its'), false); for (let s = 0; s < 9; s++) { t += 1_000; assert.equal(j.watched('its'), false); for (let i = 0; i < 600; i++) j.watched(`other ${s} ${i}`); } t += 1_000; assert.equal(j.watched('its'), true); } finally { (performance as any).now = real; }
});
await part('I594 an entry that names no owner is one whose owner nobody can see: it is waited for and then dropped, and no TypeError is called "the chain could not be asked"', async () => {
  for (const owner of [undefined, null, 'x']) {
    assert.equal(ownerState(owner as any), 'unknown'); const w = world(false); await w.j.create(entry({ owner, key: 'c', updatedAt: new Date().toISOString() })); const r = await w.guard().reconcile(); assert.deepEqual(r.map((x: any) => x.outcome), ['busy'], JSON.stringify(r.map((x: any) => x.detail)));
    await w.j.put(entry({ owner, key: 'c', updatedAt: new Date(Date.now() - 31 * 60_000).toISOString() })); assert.deepEqual((await w.guard().reconcile()).map((x: any) => x.outcome), ['dropped']); assert.equal((await w.entries()).length, 0);
  }
});

await part('I583 an envelope that names another key derivation is of another version, whatever numbers that one has; one that names none, or ours without its count, is damaged', async () => {
  const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['decrypt']) as CryptoKey, of = async (x: object) => new JournalUnreadableError('ab'.repeat(32), await unseal(k, JSON.stringify({ v: 3, iv: '00', data: '', ...x }), 600_000).catch((e) => e)).message;
  for (const x of [{ kdf: 'argon2id', m: 65536, t: 3, p: 1 }, { kdf: 'argon2id', it: 3 }, { kdf: 'scrypt', it: 'x' }]) { const m = await of(x); assert.match(m, /another version of call-guard/); assert.doesNotMatch(m, /wrong password|undefined/); }
  for (const x of [{}, { kdf: '' }, { kdf: 7 }, { kdf: 'pbkdf2-sha256' }, { kdf: 'pbkdf2-sha256', it: 0 }]) assert.match(await of(x), /wrong password or damaged file/);
});

await part('I585 the folder a person picked comes back empty: it is lost, nothing is read from it as "none" or written into it; it goes on when the backup is back, or in a folder that is picked again', async () => {
  let kept: AutoRecord | null = null, picks = 0; const p = new Paper(), page = () => autoFolder({ get: async () => kept, set: async (r) => { kept = r; } }, async () => { picks++; return p.handle(); }), f = page(), at = folderStore(f), o = { by: 'a' };
  assert.equal(await f.choose(), 'on'); assert.equal(await f.state(), 'on', 'one that nothing was put into yet'); assert.equal(await at.get('x', o), null); const one = await at.put('x', 'one', { ifVersion: null, ...o }); assert.ok(one.ok); const was = [...p.files];
  for (const g of [f, page()]) { p.files.clear(); assert.equal(await g.state(), 'lost'); await assert.rejects(folderStore(g).get('x', o)); await assert.rejects(folderStore(g).put('x', 'two', { ifVersion: null, ...o })); assert.equal(p.files.size, 0, 'written where nobody will look'); for (const [k, v] of was) p.files.set(k, v); assert.equal(await g.state(), 'on'); }
  assert.ok((await at.put('x', 'two', { ifVersion: one.version, ...o })).ok); p.files.clear(); const n_ = picks; assert.equal(await f.choose(), 'on'); assert.equal(picks, n_ + 1, 'a window'); assert.ok((await at.put('x', 'three', { ifVersion: null, ...o })).ok);
  await at.delete!('x', o); assert.equal(await f.state(), 'on', 'this device took it away itself');
});
console.log(`keep unit: ${n} ok`); process.exit(0);
