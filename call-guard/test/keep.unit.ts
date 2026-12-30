// What says that something is over, or there: a worker that ended (I580), a lock from before "the last boot" (I581), a refused request that landed and is gone from the journal (I582),
// an envelope of another version (I583), the folder a person picked for the backups that comes back empty (I585). docs/fixes/r1.md
//   node test/keep.unit.ts [part of a name]
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { hostname, uptime } from 'node:os';
import path from 'node:path';
import { unseal } from '../src/core/seal.ts';
import { JournalUnreadableError } from '../src/core/types.ts';
import { createGuardCore } from '../src/guard.ts';
import { FileJournalStore } from '../src/journal/file.ts';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { nodeLiveness, ownerState, thisOwner } from '../src/lock/owner.ts';
import { autoFolder, folderStore, type AutoRecord } from '../start/autofile.ts';
import { Paper } from './backup-first.fixture.ts';
import { tempDir } from './tmp.ts';

const only = process.argv[2]; let n = 0; const part = async (name: string, f: () => Promise<void>) => { if (only && !name.includes(only)) return; await f(); n++; console.log(`ok ${name}`); };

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
