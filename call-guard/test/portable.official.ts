// portable/official.ts (I160): the file is made with one key derivation and opened with one, and it stays the file it was: what this
// checkout writes is read by midnight-js itself and by 0.1.1-rc5 (its code from git), and what rc5 wrote is read here.
//   node test/portable.official.ts      (UPGRADE_RC5_REF=<git ref>, UPGRADE_GIT_DIR=<dir>: as test/upgrade.rc3.ts)
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MemoryLevel } from 'memory-level';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import * as nowStart from '../start/index.ts';
import * as port from '../portable/index.ts';
import { MemoryJournalStore } from '../src/browser.ts';
import { nodeLiveness } from '../src/index.ts';
import { deriveKey, encode, seal, unseal, decode } from '../src/seal.ts';
import { isolatedLocks } from '../vault/locks.ts';
import { ADDR, PSID, PW, memoryWorld, fakeChain, fakeProviders, fakeSdk, fakeFind, type WorldIo } from './start.fixture.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), GIT_DIR = process.env.UPGRADE_GIT_DIR ?? HERE;
const git = (...a: string[]) => execFileSync('git', a, { cwd: GIT_DIR, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const ref = process.env.UPGRADE_RC5_REF ?? '778248c';
try { git('cat-file', '-e', ref); } catch { console.error('portable.official: the 0.1.1-rc5 commit is not in this clone (shallow checkout?). Fetch the full history (fetch-depth: 0) or set UPGRADE_RC5_REF.'); process.exit(1); }
const prefix = git('ls-tree', '--name-only', '--full-tree', ref).split('\n').includes('call-guard') ? 'call-guard/' : '';
assert.equal(JSON.parse(git('show', `${ref}:${prefix}package.json`)).version, '0.1.1-rc5');
const root = mkdtempSync(path.join(tmpdir(), 'cg-rc5-'));
process.on('exit', () => rmSync(root, { recursive: true, force: true }));
execFileSync('sh', ['-c', `git -C "$1" archive "$2" ${['src', 'portable', 'vault', 'start', 'package.json'].join(' ')} | tar -x -C "$3"`, 'sh', prefix ? path.join(git('rev-parse', '--show-toplevel'), prefix) : git('rev-parse', '--show-toplevel'), ref, root]);
symlinkSync(path.dirname(path.dirname(createRequire(import.meta.url).resolve('memory-level/package.json'))), path.join(root, 'node_modules'));
const oldStart: typeof nowStart = await import(pathToFileURL(path.join(root, 'start/index.ts')).href);
const oldPort: typeof port = await import(pathToFileURL(path.join(root, 'portable/index.ts')).href);
assert.ok(!('keyring' in oldPort), `${ref} already has this`);

let n = 0; const ok = (what: string) => { n++; console.log(`ok ${what}`); };
let derived = 0; const s = globalThis.crypto.subtle as any;
for (const k of ['deriveBits', 'deriveKey'] as const) { const real = s[k].bind(s); Object.defineProperty(s, k, { configurable: true, value: (alg: any, ...rest: unknown[]) => { if (alg?.name === 'PBKDF2') { assert.equal(alg.iterations, 600_000); derived++; } return real(alg, ...rest); } }); }
const count = async <T>(fn: () => Promise<T>): Promise<[T, number]> => { const was = derived; const r = await fn(); return [r, derived - was]; };

const official = (password = 'Another-Store-Pass!7') => { const db = new MemoryLevel<string, string>(); return levelPrivateStateProvider<string, unknown>({ levelFactory: () => db as never, midnightDbName: `o${Math.random()}`, accountId: 'o', privateStoragePasswordProvider: () => password }); };
const STATE = { votes: 3n, big: -(2n ** 80n), secret: new Uint8Array([0, 1, 255]), nested: { list: [1, 'ünï 한국어', null, { b: 0n }], 'a.b': 7n, empty: {}, none: [] }, twice: new Uint8Array(40).fill(9) };
let device = 0;
async function open(start: typeof nowStart, io: WorldIo) {
  const db = new MemoryLevel<string, string>(), name = `D${device++}`;
  const se = await start.startCallGuard({ providers: fakeProviders(io, { nextState: (c: any) => ({ ...c, votes: c.votes + 1n }) }), name: 'both', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'en', ...(start === nowStart ? { backup: 'remind' } : {}) } as any,
    { journal: new MemoryJournalStore(), liveness: nodeLiveness(), locks: isolatedLocks(), levelFactory: () => db, password: () => PW, chain: fakeChain(io), sdk: fakeSdk(io, { nextState: (c: any) => ({ ...c, votes: c.votes + 1n }) }), find: fakeFind({ n: 0 }, { tag: 'schnorr', value: Buffer.from(name.padEnd(32, '.')).toString('hex') }), timing: { waitMs: 200, pollMs: 2, watchMinMs: 60_000, refusedSettleMs: 5 } } as any);
  return se;
}
const ADDR2 = 'b2'.repeat(32), SPEC = { contractAddress: ADDR, privateStateId: PSID, compiledContract: { name: 'x' } }, SPEC2 = { ...SPEC, contractAddress: ADDR2 };
const state = (x: any, a = ADDR) => x.vault.forContract(a).get(PSID);
const PASS = 'Backup-Pass-Word-4z#';

for (const [maker, reader, what, restores] of [[nowStart, oldStart, 'made here, restored by rc5', null], [oldStart, nowStart, 'made by rc5, restored here', 4], [nowStart, nowStart, 'made and restored here', 1]] as const) {
  const io = memoryWorld(), a = await open(maker, io);
  const j = await a.joinAsNew(SPEC, STATE); assert.ok(j.ok); assert.ok((await (j as any).contract.callTx.vote('yes')).ok); assert.ok((await a.joinAsNew(SPEC2, { votes: 1n, other: 'x' })).ok);
  const [f, made] = await count(() => a.makeBackup()); assert.ok(f.ok, f.advice.text); if (maker === nowStart) assert.equal(made, 1, 'one derivation per backup of two contracts and two signing keys');
  const was = await state(a), was2 = [await a.vault.getSigningKey(ADDR), await a.vault.getSigningKey(ADDR2)]; a.stop(); await new Promise((r) => setTimeout(r, 300));
  const b = await open(reader, io); // now: two devices in one process share midnight-js's key cache, and would derive for each other
  const [r, opened] = await count(() => b.restoreBackup((f as any).file, (f as any).code)); assert.deepEqual([r.ok, r.advice.code], [true, 'restored'], r.advice.text + JSON.stringify(r.report));
  if (restores !== null) assert.equal(opened, restores);
  assert.deepEqual(await state(b), { ...STATE, votes: 4n }); assert.deepEqual(await state(b), was); assert.deepEqual(await state(b, ADDR2), { votes: 1n, other: 'x' });
  assert.deepEqual([await b.vault.getSigningKey(ADDR), await b.vault.getSigningKey(ADDR2)], was2);
  const jb = await b.join(SPEC); assert.ok(jb.ok); assert.ok((await (jb as any).contract.callTx.vote('yes')).ok, 'and goes on');
  b.stop(); ok(`${what}: states (bigint, bytes, text), signing keys and the next request${restores === null ? '' : `; ${opened} derivation(s) to restore`}`);
}

{ // the exports inside, by midnight-js alone
  const io = memoryWorld(), a = await open(nowStart, io); await a.joinAsNew(SPEC, STATE); await a.vault.forContract(ADDR).set('second', { v: 2n });
  const f: any = await a.makeBackup(); const outer = JSON.parse(await f.file.text()); const p: any = decode(await unseal(await deriveKey(f.code, outer.salt), outer.box));
  assert.deepEqual([Object.keys(outer), p.contracts[0].export.salt, p.signingKeys.export.salt], [['format', 'v', 'salt', 'box'], outer.salt, outer.salt], 'one salt, the same outer file');
  const o = official(); assert.deepEqual(await o.forContract(ADDR).importPrivateStates(p.contracts[0].export, { password: f.code }), { imported: 2, skipped: 0, overwritten: 0 });
  assert.deepEqual([await o.forContract(ADDR).get(PSID), await o.forContract(ADDR).get('second')], [STATE, { v: 2n }]);
  assert.equal((await o.importSigningKeys(p.signingKeys.export, { password: f.code })).imported, 1); assert.deepEqual(await o.getSigningKey(ADDR), await a.vault.getSigningKey(ADDR));
  await assert.rejects(official().forContract(ADDR).importPrivateStates(p.contracts[0].export, { password: `${f.code.slice(0, -1)}!` }), 'another password');
  ok('midnight-js alone imports the exports inside a file of this version (two states, one signing key)');

  // what is damaged, or says another thing than it holds
  const again = async (edit: (p: any) => unknown) => { const q = structuredClone(p); await edit(q); return JSON.stringify({ ...outer, box: await seal(await deriveKey(f.code, outer.salt), encode(q)) }); };
  const why = async (text: string) => { const b = await open(nowStart, io); const r = await b.restoreBackup(text, f.code); b.stop(); return [r.advice.code, r.report?.rows[0].why, await state(b)]; };
  const bytes = (x: any, fn: (u: Buffer) => Buffer | void) => { const u = Buffer.from(x.encryptedPayload, 'base64'); x.encryptedPayload = (fn(u) ?? u).toString('base64'); };
  const wrap = async (payload: object) => { const k = await deriveKey(f.code, outer.salt), iv = globalThis.crypto.getRandomValues(new Uint8Array(12)); const c = Buffer.from(await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(payload)))); return Buffer.concat([Buffer.from([2]), Buffer.from(outer.salt, 'hex'), iv, c.subarray(-16), c.subarray(0, -16)]).toString('base64'); };
  const bad: Record<string, (q: any) => unknown> = {
    'one bit of a state': (q) => bytes(q.contracts[0].export, (u) => { u[u.length - 1] ^= 1; }), 'one bit of a signing key': (q) => bytes(q.signingKeys.export, (u) => { u[80] ^= 1; }), 'cut short': (q) => bytes(q.contracts[0].export, (u) => u.subarray(0, 50)),
    'another salt inside': (q) => bytes(q.contracts[0].export, (u) => { u[5] ^= 1; }), 'layout 9': (q) => bytes(q.contracts[0].export, (u) => { u[0] = 9; }), 'layout 1, the old rounds': (q) => bytes(q.contracts[0].export, (u) => { u[0] = 1; }),
    'a count that does not fit': async (q) => { q.contracts[0].export.encryptedPayload = await wrap({ version: 1, stateCount: 3, states: { [PSID]: '{"json":1}' } }); }, 'version 2 inside': async (q) => { q.contracts[0].export.encryptedPayload = await wrap({ version: 2, stateCount: 1, states: { [PSID]: '{"json":1}' } }); },
    'a state that is no superjson': async (q) => { q.contracts[0].export.encryptedPayload = await wrap({ version: 1, stateCount: 2, states: { [PSID]: '{', second: '{"json":1}' } }); }, 'a signing key of a kind nobody has': async (q) => { q.signingKeys.export.encryptedPayload = await wrap({ version: 1, keyCount: 1, keys: { [ADDR]: { tag: 'rsa', value: 'ab'.repeat(32) } } }); },
    'the two exports swapped': (q) => { [q.contracts[0].export.encryptedPayload, q.signingKeys.export.encryptedPayload] = [q.signingKeys.export.encryptedPayload, q.contracts[0].export.encryptedPayload]; } };
  for (const [name, edit] of Object.entries(bad)) assert.deepEqual(await why(await again(edit)), ['backup-unreadable', 'contents', null], name);
  ok(`${Object.keys(bad).length} damaged or false exports: unreadable, nothing written`);
  // written in a way this code does not read (here: the other base64 alphabet), and midnight-js does
  const url = (x: any) => { x.encryptedPayload = x.encryptedPayload.replaceAll('+', '-').replaceAll('/', '_'); };
  const text = await again((q) => { url(q.contracts[0].export); url(q.signingKeys.export); }); const b = await open(nowStart, io); const r = await b.restoreBackup(text, f.code); assert.deepEqual([r.ok, r.advice.code], [true, 'restored'], JSON.stringify(r.report)); assert.deepEqual(await state(b), STATE); b.stop(); a.stop();
  ok('an export of a layout this code does not know: the installed midnight-js reads it');
}
{ // keys known already
  const by = await port.newBackupKey(PASS); assert.equal(by.key.extractable, false); const io = memoryWorld(), a = await open(nowStart, io); await a.joinAsNew(SPEC, STATE);
  const { exportBackup, inspectBackup, fromVault, keyring } = port; const o = { password: PASS, vault: fromVault(a.vault), journal: new MemoryJournalStore(), networkId: 'undeployed', anchor: { read: async () => ({ genesis: 'ab'.repeat(32), height: 1, blockHash: 'cd'.repeat(32), chainTime: new Date().toISOString() }) } as any };
  const [f, d1] = await count(() => exportBackup({ ...o, sealKey: by })), [g, d2] = await count(() => exportBackup(o)); assert.deepEqual([d1, d2], [0, 1]); assert.equal(JSON.parse(f.file).salt, by.salt); assert.notEqual(JSON.parse(g.file).salt, by.salt);
  const ctx = { password: PASS, vault: fromVault(a.vault), guard: a.guard as any, networkId: 'undeployed', anchor: o.anchor, keys: keyring() };
  const [i1, d3] = await count(() => inspectBackup(f.file, ctx)), [, d4] = await count(() => inspectBackup(f.file, ctx)), [, d5] = await count(() => inspectBackup(f.file, { ...ctx, keys: keyring([{ ...by, password: PASS }]) }));
  assert.equal(i1.rows[0].verdict, 'same', JSON.stringify(i1.rows)); assert.deepEqual([d3, d4, d5], [1, 0, 0]); a.stop();
  const [pol, d6] = await count(() => Promise.all([PASS, 'short', 'aaaaaaaaaaaaaaaaaaaaaaaa', 'Abcdefgh-12345678-xyzw', ''].map((x) => port.passwordOk(x)))); assert.deepEqual([pol, d6], [[true, false, false, false, false], 0], 'the policy costs no derivation');
  ok('derivations: a backup 1, 0 with the key of before; a file read twice 1, 0 with its key; the password policy 0');
}
console.log(`portable.official: ${n} ok`); process.exit(0);
