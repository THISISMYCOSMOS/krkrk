// P5 (COMPLETION-CRITERIA-V2 4.3 ③, V-I16): no plaintext marker in a backup file, and none of the secrets in events,
// rows or errors. Markers sit in a private state, in the next state of a carried call and in a signing key; the
// backup and vault passwords are markers too. Searched: the file text, the box's ciphertext bytes, and each marker
// also as hex and base64. Events and rows carry no state hash either (3.3.4). The in-memory staging store is opened,
// its key cache invalidated and closed the same number of times on every path (1.3.4), and nothing reaches the disk.
//   node test/portable.plaintext.ts
import assert from 'node:assert/strict';
import { readdirSync, existsSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FakeNet, makeDevice, sk, test, finish, A1, A2, PW, BPW, H, backupOf, inspect, doImport, rowOf, forge, officialExport } from './portable.fixture.ts';
import { stagingCounters, type ImportEvent } from '../portable/index.ts';

const MARK = { state: 'PLAINTEXT-MARKER-STATE-7d1f', bytes: 'PLAINTEXT-MARKER-BYTES-55aa', next: 'PLAINTEXT-MARKER-NEXT-c3e9', other: 'PLAINTEXT-MARKER-OTHER-0b42' };
const SIGNING = { tag: 'schnorr', value: 'c0ffee' + '5a'.repeat(29) };
const enc = new TextEncoder();
const forms = (m: string) => [m, Buffer.from(m).toString('hex'), Buffer.from(m).toString('base64').replace(/=+$/, ''), Buffer.from(m).toString('base64url').replace(/=+$/, '')];
const SECRETS = [...Object.values(MARK), SIGNING.value, PW, BPW].flatMap(forms);
const hits = (hay: string) => SECRETS.filter((s) => hay.includes(s));
const balanced = () => { const c = stagingCounters(); assert.equal(c.invalidated, c.opened, `staging key cache invalidated each time: ${JSON.stringify(c)}`); assert.equal(c.closed, c.opened, `staging store closed each time: ${JSON.stringify(c)}`); return c; };

async function setup() {
  const net = new FakeNet();
  const a = await makeDevice('A', net), b = await makeDevice('B', net);
  const s1 = { secret: MARK.state, raw: enc.encode(MARK.bytes), n: 1n };
  await a.vault.forContract(A1).set('s1', s1);
  await a.vault.forContract(A2).set('x', { secret: MARK.other });
  await a.vault.setSigningKey(A1, SIGNING);
  const tx = 'abcd0001';
  await a.guard.open({ contractAddress: A1, privateStateId: 's1', circuitId: 'vote', txIds: [tx], ttl: new Date(net.time + 600_000), nextPrivateState: { secret: MARK.next, n: 2n } });
  return { net, a, b, tx, s1 };
}

test('P5: the backup file holds no marker (text, ciphertext bytes, hex, base64); exactly four outer fields', async () => {
  const { a, s1 } = await setup();
  const { file, carried } = await backupOf(a, { includeSigningKeys: true });
  const hashes = [H(s1), H({ secret: MARK.next, n: 2n }), H({ secret: MARK.other }), H(SIGNING)];
  assert.equal(carried, 1);
  const outer = JSON.parse(file);
  assert.deepEqual(Object.keys(outer).sort(), ['box', 'format', 'salt', 'v']);
  const box = JSON.parse(outer.box);
  assert.deepEqual(Object.keys(box).sort(), ['data', 'it', 'iv', 'kdf', 'v']);
  assert.equal(box.it, 600_000);
  const cipher = Buffer.from(box.data, 'base64').toString('latin1');
  const found = [...hits(file), ...hits(cipher)];
  console.log(`     file ${file.length} bytes; markers searched ${SECRETS.length} forms; found ${found.length}`);
  assert.deepEqual(found, []);
  assert.ok(!hashes.some((h) => file.includes(h) || cipher.includes(h)), 'no state hash outside the box');
  assert.ok(!/network|genesis|scope|vaultId|contractAddress|acct-1|a1a1a1/.test(file), 'no plain metadata outside the box');
});

test('P5: events, rows and errors carry no marker, no password and no state hash', async () => {
  const { net, a, b, tx, s1 } = await setup();
  const { file } = await backupOf(a, { includeSigningKeys: true });
  net.landed.set(tx, 'SucceedEntirely');
  const events: ImportEvent[] = [];
  const hashes = [H(s1), H({ secret: MARK.next, n: 2n }), H({ secret: MARK.other }), H(SIGNING)];
  const rep = await doImport(b, file, undefined, { onImport: (e) => events.push(e) });
  assert.equal(rowOf(rep, sk(b, A1, 's1')).outcome, 'stored');
  assert.equal(events.length, rep.rows.length);
  const ev = JSON.stringify(events);
  assert.deepEqual(hits(ev), []); assert.ok(!hashes.some((h) => ev.includes(h)), 'no state hash in events');
  const details = rep.rows.map((r) => r.detail).join('\n');
  assert.deepEqual(hits(details), []); assert.ok(!hashes.some((h) => details.includes(h)), 'no state hash in details');
  // failure paths: their messages
  const errs: string[] = [];
  const grab = async (p: Promise<unknown>) => { try { await p; errs.push('(no error)'); } catch (err) { errs.push(`${String(err)} ${JSON.stringify(err)} ${String((err as Error).stack)}`); } };
  await grab(backupOf(a, { password: 'Weak-' }));
  net.offline = true;
  await grab(backupOf(a));
  await grab(doImport(b, file));
  net.offline = false;
  const c = await makeDevice('C', net);
  await c.vault.forContract(A1).set('s1', { secret: MARK.other });
  const shown = rowOf(await inspect(c, file), sk(c, A1, 's1'));
  await c.vault.forContract(A1).set('s1', { secret: MARK.other, n: 3n });
  await grab(doImport(c, file, { [sk(c, A1, 's1')]: { take: 'backup', seen: shown.seen! } }));
  const wrong = await inspect(b, file, { password: 'Wrong-Pass-Word-3x*' });
  errs.push(wrong.rows[0].detail);
  const all = errs.join('\n');
  assert.equal(errs.filter((e) => e === '(no error)').length, 0, all);
  assert.deepEqual(hits(all), []);
  assert.ok(!all.includes('Weak-'), 'the refused password is not echoed');
});

// The disk check runs in a child process with its own empty working directory and TMPDIR: other processes on the machine
// write to the shared temp directory, so "nothing new in /tmp" cannot be told apart there.
const SANDBOX = process.env.PORTABLE_P5_SANDBOX === '1';
test('P5 / 1.3.4: the staging store is memory only, its key cache invalidated and closed on every path', async () => {
  if (!SANDBOX) {
    const box = mkdtempSync(join(tmpdir(), 'cg-portable-p5-'));
    const tmp = join(box, 'tmp'), cwd = join(box, 'cwd');
    mkdirSync(tmp); mkdirSync(cwd);
    try {
      const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { cwd, encoding: 'utf8', timeout: 240_000, env: { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp, ONLY: 'staging store is memory only', PORTABLE_P5_SANDBOX: '1' } });
      for (const l of `${r.stdout}${r.stderr}`.split('\n').filter((l) => /^\s+(staging|sandbox)|^FAIL|Error/.test(l))) console.log(`  ${l.trim().startsWith('FAIL') ? '' : '   '}${l.trim()}`);
      assert.equal(r.status, 0, `sandboxed run failed:\n${r.stdout}\n${r.stderr}`);
      assert.match(r.stdout, /1\/1 passed/);
      assert.deepEqual(readdirSync(cwd), [], 'nothing written to the working directory');
      assert.deepEqual(readdirSync(tmp), [], 'nothing written to the temp directory');
      console.log(`     sandbox: working directory and TMPDIR empty after the run (0 files)`);
    } finally { rmSync(box, { recursive: true, force: true }); }
    return;
  }
  assert.equal(tmpdir(), process.env.TMPDIR, 'the sandbox temp directory is in use');
  const cwd = readdirSync('.').sort().join(','), tmp = readdirSync(tmpdir()).sort().join(',');
  const { net, a, b } = await setup();
  const { file } = await backupOf(a);
  balanced();
  await doImport(b, file); balanced();
  await inspect(b, file, { password: 'Wrong-Pass-Word-3x*' }); balanced();
  const bad = await forge(file, async (q) => { q.contracts[0].export = await officialExport(A1, { s1: { other: 1 } }, 'Inner-Pass-Word-5m%'); });
  assert.equal((await inspect(b, bad)).rows[0].verdict, 'unreadable'); balanced();
  await backupOf(a, { password: 'aaaaaaaaaaaaaaaaaaaa' }).catch(() => {}); balanced();
  // an export official.ts does not read (the other base64 alphabet stands for one): the staging store and the installed midnight-js
  const other = (f: string, more: (q: any) => unknown = () => {}) => forge(f, async (q) => { await more(q); for (const x of [...q.contracts.map((c: any) => c.export), q.signingKeys?.export]) if (x) x.encryptedPayload = `${x.encryptedPayload.replaceAll('+', '-').replaceAll('/', '_')}`; });
  assert.equal(stagingCounters().opened, 0, 'nothing is staged for a file of this format'); const way = await other(file); if (way !== file) for (let i = 0; i < 3; i++) { await inspect(b, way); balanced(); }
  assert.equal((await inspect(b, await other(file, async (q) => { q.contracts[0].export = await officialExport(A1, { s1: { other: 1 } }); }))).rows[0].verdict, 'unreadable'); balanced();
  assert.equal((await inspect(b, await other(file, async (q) => { q.contracts[0].export = await officialExport(A1, { s1: { other: 1 } }, 'Inner-Pass-Word-5m%'); }))).rows[0].verdict, 'unreadable'); balanced();
  // a failure while the states are read
  const broken = { ...a.port, read: async () => { throw new Error('read failed'); } };
  await backupOf(a, { vault: broken as never }).catch(() => {}); balanced();
  net.offline = true; await backupOf(a).catch(() => {}); net.offline = false; balanced();
  const c = balanced();
  console.log(`     staging stores opened ${c.opened}, key caches invalidated ${c.invalidated}, closed ${c.closed}`);
  assert.ok(c.opened >= 6);
  assert.ok(!existsSync('call-guard-stage'), 'no Level directory named after the staging store');
  assert.equal(readdirSync('.').sort().join(','), cwd, 'nothing new in the working directory');
  assert.equal(readdirSync(tmpdir()).sort().join(','), tmp, 'nothing new in the temp directory');
});

await finish('portable P5 plaintext');
