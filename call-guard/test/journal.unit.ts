// Journal file: encrypted, survives a reopen, one open entry per private state, bad files reported not thrown.
// node test/journal.unit.ts
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { FileJournalStore, JournalUnreadableError, keyOf } from '../src/journal.ts';
const dir = mkdtempSync(path.join(tmpdir(), 'cg-'));
const secret = new Uint8Array([0xde, 0xad, 0xbe, 0xef, 1, 2, 3, 4]);
const key = keyOf('c', 'votingPrivateState');
const e = { key, id: 'x1', contractAddress: 'c', privateStateId: 'votingPrivateState', circuitId: 'voteCommit', phase: 'built' as const,
  owner: { pid: 1, host: 'h', run: 'r' }, prevHash: 'h', nextPrivateState: { secretKey: secret, vote: true, n: 5n }, createdAt: 'now', updatedAt: 'now' };
const s = new FileJournalStore(dir, 'correct horse battery');
assert.equal(await s.create(e), true);
assert.equal(await s.create({ ...e, id: 'x2' }), false); console.log('ok second open call on the same private state refused');
const raw = readdirSync(dir).filter((f) => f.endsWith('.entry')).map((f) => readFileSync(path.join(dir, f), 'utf8')).join('');
for (const needle of ['votingPrivateState', 'deadbeef', 'voteCommit', '"vote"']) assert.ok(!raw.includes(needle), `plaintext leak: ${needle}`);
console.log('ok no plaintext on disk');
const back = await new FileJournalStore(dir, 'correct horse battery').get(key);
assert.deepEqual(back?.nextPrivateState, e.nextPrivateState); assert.equal(back?.id, 'x1'); console.log('ok reopen restores bigint/bytes');
await assert.rejects(new FileJournalStore(dir, 'wrong password here').get(key), JournalUnreadableError); console.log('ok wrong password refused');
const l = await new FileJournalStore(dir, 'wrong password here').list();
assert.equal(l.entries.length, 0); assert.equal(l.unreadable.length, 1); console.log('ok list reports unreadable instead of throwing');
writeFileSync(path.join(dir, `${keyOf('c', 'other')}.entry`), '');
assert.equal(await s.get(keyOf('c', 'other')), null); console.log('ok empty leftover of a crash inside create() reads as none');

// I3 durability: create() fsyncs the file and then the directory; put() fsyncs the tmp file BEFORE rename and the
// directory AFTER it. Traced by patching node:fs (syncBuiltinESMExports updates the ESM bindings file.ts imported).
{
  const { createRequire, syncBuiltinESMExports } = await import('node:module');
  const fs = createRequire(import.meta.url)('node:fs');
  const orig = { openSync: fs.openSync, fsyncSync: fs.fsyncSync, renameSync: fs.renameSync, closeSync: fs.closeSync, linkSync: fs.linkSync };
  const log: string[] = []; const fdPath = new Map<number, string>(); let dirSyncError: string | null = null;
  fs.openSync = (p: string, ...r: any[]) => { const fd = orig.openSync(p, ...r); fdPath.set(fd, String(p)); return fd; };
  fs.fsyncSync = (fd: number) => {
    const p = fdPath.get(fd)!; const isDir = !p.endsWith('.tmp') && !p.endsWith('.entry');
    if (isDir && dirSyncError) { const e: any = new Error(dirSyncError); e.code = dirSyncError; throw e; }
    log.push(`fsync:${isDir ? 'dir' : p.endsWith('.tmp') ? 'tmp' : 'entry'}`); return orig.fsyncSync(fd);
  };
  fs.renameSync = (a: string, b: string) => { log.push('rename'); return orig.renameSync(a, b); };
  // links of lock files (<key>.lock, not fsynced) are left out: only the entry and salt names matter for I3
  fs.linkSync = (a: string, b: string) => { if (/\.entry$|salt$/.test(String(b))) log.push(`link:${String(b).endsWith('salt') ? 'salt' : 'entry'}`); return orig.linkSync(a, b); };
  syncBuiltinESMExports();
  try {
    const d2 = mkdtempSync(path.join(tmpdir(), 'cg-sync-')); const s2 = new FileJournalStore(d2, 'correct horse battery');
    assert.deepEqual(log, ['fsync:tmp', 'link:salt', 'fsync:dir'], `salt: ${log}`); log.length = 0;
    const e2 = { ...e, key: keyOf('c', 'sync') };
    await s2.create(e2); assert.deepEqual(log, ['fsync:tmp', 'link:entry', 'fsync:dir'], `create: ${log}`);
    log.length = 0; await s2.put({ ...e2, phase: 'submitting' as any });
    assert.deepEqual(log, ['fsync:tmp', 'rename', 'fsync:dir'], `put: ${log}`);
    // platforms that cannot fsync a directory (Windows: EISDIR / EPERM): skipped, the write still succeeds
    for (const code of ['EISDIR', 'EPERM']) { dirSyncError = code; await s2.put({ ...e2, phase: 'submitted' as any }); }
    assert.equal((await s2.get(e2.key))?.phase, 'submitted');
    // any other directory fsync error is a real failure and is reported
    dirSyncError = 'EIO'; await assert.rejects(s2.put({ ...e2, phase: 'submitted' as any }), /EIO/); dirSyncError = null;
    console.log('ok I3 file journal: salt and create write a tmp file, fsync it, link it (never visible half-written), then fsync the dir; put fsyncs tmp before rename and dir after; EISDIR/EPERM on dir fsync tolerated, EIO reported');
  } finally { Object.assign(fs, orig); syncBuiltinESMExports(); }
}

// Fable recommendation 7: an entry file moved under another key's name is unreadable (not silently another call).
{
  const d3 = mkdtempSync(path.join(tmpdir(), 'cg-key-')); const s3 = new FileJournalStore(d3, 'correct horse battery');
  const ka = keyOf('c', 'a'), kb = keyOf('c', 'b');
  await s3.create({ ...e, key: ka });
  writeFileSync(path.join(d3, `${kb}.entry`), readFileSync(path.join(d3, `${ka}.entry`), 'utf8'));
  await assert.rejects(s3.get(kb), (err: any) => err instanceof JournalUnreadableError && /does not match its file name/.test(err.message));
  assert.equal((await s3.get(ka))?.key, ka);
  const l3 = await s3.list(); assert.equal(l3.entries.length, 1); assert.deepEqual(l3.unreadable.map((u) => u.key), [kb]);
  console.log('ok entry copied under another key\'s file name -> unreadable (JournalUnreadableError), the original still reads, list reports it');
}

// Fable recommendation 3: a LIVE holder keeps its hold past holdStaleMs (refreshed every holdStaleMs / 3); a holder
// that stopped refreshing (simulated by an old timestamp from a dead run) is broken by age as before.
{
  const d4 = mkdtempSync(path.join(tmpdir(), 'cg-hold-'));
  const a = new FileJournalStore(d4, 'correct horse battery', { holdStaleMs: 300 });
  const b = new FileJournalStore(d4, 'correct horse battery', { holdStaleMs: 300 });
  const k = keyOf('c', 'hold');
  const rel = await a.hold(k); assert.ok(rel);
  await new Promise((r) => setTimeout(r, 1200)); // 4x holdStaleMs
  assert.equal(await b.hold(k), null, 'live holder lost its hold after holdStaleMs');
  await rel!(); const rel2 = await b.hold(k); assert.ok(rel2, 'released hold not taken'); await rel2!();
  // a hold nobody refreshes (its writer is gone): broken once older than holdStaleMs
  writeFileSync(path.join(d4, `${k}.hold`), JSON.stringify({ pid: process.pid, host: 'h', run: 'old', at: Date.now() - 1000, n: 'x' }));
  const rel3 = await b.hold(k); assert.ok(rel3, 'unrefreshed hold not broken'); await rel3!();
  console.log('ok hold: a live holder keeps it past holdStaleMs (refreshed), a released one is free, an unrefreshed one older than holdStaleMs is broken');
}

// Fable F2 recommendation 2: holdStaleMs must be finite and positive (Infinity/NaN used to overflow the refresh
// interval to 1 ms); a very large finite value is clamped to setInterval's maximum (no overflow, no rewrites).
{
  const d5 = mkdtempSync(path.join(tmpdir(), 'cg-stale-'));
  for (const v of [Infinity, NaN, 0, -1, '600000' as any]) assert.throws(() => new FileJournalStore(d5, 'correct horse battery', { holdStaleMs: v }), /holdStaleMs must be a finite positive/, `holdStaleMs ${String(v)}`);
  const warnings: string[] = []; const onWarn = (w: Error) => warnings.push(w.name); process.on('warning', onWarn);
  const big = new FileJournalStore(d5, 'correct horse battery', { holdStaleMs: 1e12 }); // ~31 years: interval clamped
  const k = keyOf('c', 'big'); const hf = path.join(d5, `${k}.hold`);
  const rel = await big.hold(k); assert.ok(rel); const first = readFileSync(hf, 'utf8'); let changes = 0;
  for (let i = 0; i < 30; i++) { await new Promise((r) => setTimeout(r, 10)); if (readFileSync(hf, 'utf8') !== first) changes++; }
  await rel!(); process.off('warning', onWarn);
  assert.equal(changes, 0, 'hold file rewritten'); assert.ok(!warnings.includes('TimeoutOverflowWarning'), 'TimeoutOverflowWarning');
  console.log('ok holdStaleMs: Infinity/NaN/0/-1/non-number refused in the constructor; 1e12 ms is clamped (hold file not rewritten in 300 ms, no TimeoutOverflowWarning)');
}

// Fable F2 recommendation 3: a hold taken over by another process (this one was frozen past holdStaleMs) is marked
// lost; refreshing stops and never touches the new holder's file; release leaves it alone. callTx then sends nothing.
{
  const d6 = mkdtempSync(path.join(tmpdir(), 'cg-lost-'));
  const a = new FileJournalStore(d6, 'correct horse battery', { holdStaleMs: 300 });
  const k = keyOf('c', 'lost'); const hf = path.join(d6, `${k}.hold`);
  const rel = await a.hold(k); assert.ok(rel); assert.equal(rel!.lost?.(), false);
  const theirs = JSON.stringify({ pid: process.pid, host: 'other', run: 'b', at: Date.now(), n: 'theirs' });
  writeFileSync(hf, theirs); // broken and re-taken by another process
  assert.equal(rel!.lost?.(), true);
  await new Promise((r) => setTimeout(r, 350)); // past a refresh tick
  assert.equal(readFileSync(hf, 'utf8'), theirs, 'refresh overwrote the new holder'); assert.equal(rel!.lost?.(), true);
  await rel!(); assert.equal(readFileSync(hf, 'utf8'), theirs, 'release removed the new holder');
  console.log('ok hold taken over: lost() true, refresh stops and leaves the new holder\'s file, release leaves it too');

  // the guard: the hold is taken over while the call builds -> PendingCallError before the bytes leave, entry dropped
  const { createCallGuard, PendingCallError } = await import('../src/index.ts');
  const d7 = mkdtempSync(path.join(tmpdir(), 'cg-lostcall-'));
  const j = new FileJournalStore(d7, 'correct horse battery', { holdStaleMs: 60_000 });
  const store = new Map<string, any>([['ps', { n: 0n }]]); let sent = 0;
  const kk = keyOf('c1', 'ps'); const hold7 = path.join(d7, `${kk}.hold`);
  const providers: any = {
    privateStateProvider: { forContract: () => ({ get: async (x: string) => store.get(x) ?? null, set: async (x: string, v: unknown) => { store.set(x, v); } }) },
    midnightProvider: { submitTx: async (f: any) => { sent++; return f.id; } },
  };
  const sdk = {
    createUnprovenCallTx: async () => { writeFileSync(hold7, theirs); return { private: { nextPrivateState: { n: 1n }, unprovenTx: { id: 'aa1', ttl: Date.now() + 3_600_000 } } }; },
    submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx),
    inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
  };
  const chain: any = { observe: async () => ({ time: new Date(), found: null, network: 'g1' }), genesis: async () => 'g1' };
  const g = createCallGuard(providers, { journal: j, sdk, chain, waitMs: 5, pollMs: 1 });
  await assert.rejects(g.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'vote', args: [] } as any), (err: any) => err instanceof PendingCallError && /taken over/.test(err.message));
  assert.equal(sent, 0, 'sent under a lost hold'); assert.equal((await j.list()).entries.length, 0, 'entry kept'); assert.deepEqual(store.get('ps'), { n: 0n });
  assert.equal(readFileSync(hold7, 'utf8'), theirs, 'the new holder\'s hold was removed');
  console.log('ok callTx under a hold taken over while building: PendingCallError before submit, node never called, journal entry dropped, the new holder\'s hold untouched');
}

// I30 (W7): a hold whose release failed (unlink EIO) is abandoned, not live: this process (any FileJournalStore on the
// folder) takes the key again at once instead of waiting holdStaleMs; the release still throws (the guard warns).
// An operation lock whose removal failed does not change what put/remove did, and does not block the next one.
// I31 support: remove() whose unlink happened but whose directory fsync failed throws with removed: true; the file is gone.
{
  const { createRequire, syncBuiltinESMExports } = await import('node:module');
  const fs = createRequire(import.meta.url)('node:fs');
  const orig = { rmSync: fs.rmSync, openSync: fs.openSync, fsyncSync: fs.fsyncSync };
  let failRm: RegExp | null = null; let dirSyncFails = false; const fdPath = new Map<number, string>();
  const eio = (what: string) => Object.assign(new Error(`EIO: i/o error, ${what} (injected)`), { code: 'EIO' });
  fs.rmSync = (p: string, ...r: any[]) => { if (failRm?.test(String(p))) { failRm = null; throw eio('unlink'); } return orig.rmSync(p, ...r); };
  fs.openSync = (p: string, ...r: any[]) => { const fd = orig.openSync(p, ...r); fdPath.set(fd, String(p)); return fd; };
  fs.fsyncSync = (fd: number) => { if (dirSyncFails && !/\.(tmp|entry)$/.test(fdPath.get(fd) ?? '.tmp')) throw eio('fsync'); return orig.fsyncSync(fd); };
  syncBuiltinESMExports();
  try {
    const d = mkdtempSync(path.join(tmpdir(), 'cg-release-'));
    const a = new FileJournalStore(d, 'correct horse battery', { holdStaleMs: 60_000 });
    const b = new FileJournalStore(d, 'correct horse battery', { holdStaleMs: 60_000 });
    const k = keyOf('c', 'release'); const hf = path.join(d, `${k}.hold`);
    const r1 = await a.hold(k); assert.ok(r1);
    assert.equal(await b.hold(k), null, 'a live hold of this process must block (same pid, same run)');
    failRm = /\.hold$/; await assert.rejects(r1!(), /EIO/); assert.ok(existsSync(hf), 'the failed release left its hold file');
    const r2 = await a.hold(k); assert.ok(r2, 'own hold whose release failed blocked this process'); await r2!(); assert.equal(existsSync(hf), false);
    const r3 = await a.hold(k); failRm = /\.hold$/; await assert.rejects(r3!(), /EIO/);
    const r4 = await b.hold(k); assert.ok(r4, 'another store of this process blocked by the abandoned hold'); await r4!();
    assert.deepEqual(readdirSync(d).filter((f) => f.startsWith(k)), []);
    console.log('ok I30 file journal: a hold whose release failed (unlink EIO) throws, and this process (same or another store on the folder) takes the key again at once; a live hold still blocks');

    const e9 = { ...e, key: keyOf('c', 'oplock') };
    await a.create(e9);
    failRm = /\.lock$/; await a.put({ ...e9, phase: 'submitting' as any }); // the write happened: its result stands
    assert.equal((await a.get(e9.key))?.phase, 'submitting'); assert.ok(existsSync(path.join(d, `${e9.key}.lock`)), 'the failed unlock left the operation lock');
    const t0 = Date.now(); await b.put({ ...e9, phase: 'submitted' as any });
    assert.ok(Date.now() - t0 < 1000, `next put waited ${Date.now() - t0} ms for an abandoned operation lock`);
    assert.equal((await a.get(e9.key))?.phase, 'submitted'); assert.equal(existsSync(path.join(d, `${e9.key}.lock`)), false);
    failRm = /\.lock$/; await assert.rejects(a.put({ ...e9, id: 'someone-else' }), /belongs to another call/); // the put's own error stands too
    console.log('ok I30 operation lock: a failed unlock does not turn a done put into an error (nor replace its own error), and the next put does not wait for it');

    const ek = { ...e, key: keyOf('c', 'rmsync') }; const ef = path.join(d, `${ek.key}.entry`);
    await a.create(ek); dirSyncFails = true;
    await assert.rejects(a.remove(ek.key, ek.id), (err: any) => err.code === 'EIO' && err.removed === true);
    dirSyncFails = false; assert.equal(existsSync(ef), false); assert.equal(await a.get(ek.key), null);
    await a.remove(ek.key, ek.id); // none now: no change, no error
    await a.create(ek); dirSyncFails = true;
    await assert.rejects(a.remove(ek.key), (err: any) => err.code === 'EIO' && err.removed === true); dirSyncFails = false;
    await a.create(ek); dirSyncFails = true;
    await assert.rejects(a.put({ ...ek, phase: 'submitting' as any }), (err: any) => err.code === 'EIO' && err.removed === undefined); dirSyncFails = false;
    await a.remove(ek.key, 'not-this-call'); assert.ok(await a.get(ek.key), 'remove with another id removed the entry');
    console.log('ok remove then directory fsync EIO: throws with removed: true and the file is gone (also without id); a later remove(key, id) is a no-op; put\'s fsync error carries no removed');
  } finally { Object.assign(fs, orig); syncBuiltinESMExports(); }
}

// B9: call-guard/seal (src/seal.ts) is the journal's own envelope and codec: a box a FileJournalStore wrote opens with
// deriveKey(password, salt) + unseal + decode, and a box sealed with them is read by the store (same key, same bytes).
{
  const S = await import('../src/seal.ts');
  assert.deepEqual(Object.keys(S).sort(), ['PBKDF2_ITERATIONS', 'decode', 'deriveKey', 'deriveTagKey', 'encode', 'newSalt', 'seal', 'tagWith', 'unseal']);
  const d = mkdtempSync(path.join(tmpdir(), 'cg-seal-')); const pw = 'correct horse battery';
  const st = new FileJournalStore(d, pw);
  const old = { ...e, key: keyOf('c', 'sealed'), id: 's1' }; // an entry without era (as 0.1.1-rc1 wrote): read back unchanged
  await st.create(old);
  const k = await S.deriveKey(pw, readFileSync(path.join(d, 'salt'), 'utf8').trim());
  const opened = S.decode<any>(await S.unseal(k, readFileSync(path.join(d, `${old.key}.entry`), 'utf8')));
  assert.deepEqual(opened, old); assert.equal('era' in opened, false);
  const mine = { ...e, key: keyOf('c', 'sealed2'), id: 's2', era: 'v9', nextPrivateState: { n: 7n, b: new Uint8Array([9, 8]) } };
  writeFileSync(path.join(d, `${mine.key}.entry`), await S.seal(k, S.encode(mine)));
  assert.deepEqual(await st.get(mine.key), mine);
  assert.equal(S.newSalt().length, 64); assert.equal(S.PBKDF2_ITERATIONS, 600_000);
  await assert.rejects(S.unseal(await S.deriveKey('wrong password here', S.newSalt(), 1000), await S.seal(k, 'x')));
  console.log('ok B9 call-guard/seal: a FileJournalStore box opens with deriveKey + unseal + decode (an entry without era reads back as written), and a box sealed with seal + encode is read by the store');
}

// R4 (was README limit): the same password typed on another system arrives in another Unicode form (NFC / NFD). The journal
// seals with the password as typed (so a journal made before this still opens, and an older version opens the new boxes),
// and reads with the other form too. A box that names another key derivation is unreadable by name, never tried.
{
  const nfc = '비밀번호를아주길게씁니다é'.normalize('NFC'), nfd = nfc.normalize('NFD'); assert.notEqual(nfc, nfd);
  const S = await import('../src/seal.ts');
  for (const [made, typed] of [[nfc, nfd], [nfd, nfc], [nfd, nfd]]) {
    const d = mkdtempSync(path.join(tmpdir(), 'cg-nf-')); const key = keyOf('c', 'nf');
    // the box as every version up to 0.1.1-rc3 sealed it: the key of the raw typed password alone
    const st0 = new FileJournalStore(d, made); await st0.create({ ...e, key, id: 'n1' });
    const salt = readFileSync(path.join(d, 'salt'), 'utf8').trim(), file = path.join(d, `${key}.entry`);
    assert.equal(S.decode<any>(await S.unseal(await S.deriveKey(made, salt), readFileSync(file, 'utf8'))).id, 'n1', 'sealed with the password as typed');
    writeFileSync(file, await S.seal(await S.deriveKey(made, salt), S.encode({ ...e, key, id: 'old' })));
    const st = new FileJournalStore(d, typed); assert.equal((await st.get(key))?.id, 'old');
    await st.put({ ...e, key, id: 'old', phase: 'submitting' as any }); assert.equal((await new FileJournalStore(d, made).get(key))?.phase, 'submitting', 'and back');
    await assert.rejects(new FileJournalStore(d, `${typed}x`).get(key), (x: any) => x instanceof JournalUnreadableError && x.name === 'JournalUnreadableError');
  }
  const { deriveKeys } = await import('../src/core/seal.ts');
  assert.deepEqual([(await deriveKeys('correct horse battery', 'ab')).length, (await deriveKeys(nfc, 'ab')).length, (await deriveKeys(nfd, 'ab')).length], [1, 2, 2], 'one key for a password with one form');
  assert.equal((await deriveKeys('가각간갇갈'.normalize('NFD'), 'ab')).length, 1, 'a form under 12 characters never made a journal');
  // the envelope
  const d = mkdtempSync(path.join(tmpdir(), 'cg-env-')); const key = keyOf('c', 'env'); const st = new FileJournalStore(d, 'correct horse battery'); await st.create({ ...e, key, id: 'v1' });
  const file = path.join(d, `${key}.entry`); const good = readFileSync(file, 'utf8');
  for (const [name, change] of [['another kdf', { kdf: 'argon2id' }], ['no kdf', { kdf: undefined }], ['another count', { it: 1000 }], ['no count', { it: undefined }], ['a bad count', { it: '600000' }]] as const) {
    writeFileSync(file, JSON.stringify({ ...JSON.parse(good), ...change }));
    await assert.rejects(st.get(key), (x: any) => x instanceof JournalUnreadableError && /unsupported journal envelope/.test(x.message), name);
    assert.equal((await st.list()).unreadable.length, 1, name); assert.equal(await st.create({ ...e, key, id: 'v2' }), false, `${name}: the slot is not free`);
  }
  writeFileSync(file, good); assert.equal((await st.get(key))?.id, 'v1');
  const k1 = await S.deriveKey('correct horse battery', 'ab', 1000); assert.equal(await S.unseal(k1, await S.seal(k1, 'x', 1000)), 'x', 'call-guard/seal: a count of the caller\'s own still opens');
  console.log('ok R4 journal password: NFC and NFD forms open each other\'s entries (sealed as typed, one key when there is one form), other letters stay unreadable; a box naming another kdf or count is unreadable by name, slot kept');
}
