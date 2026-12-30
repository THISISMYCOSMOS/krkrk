// C12 / A3: `doctor --bundle` (producer cli) and the Lace page's "export log" (producer browser) validate against ONE schema
// (support/schema.ts = support/schema.json) and neither holds a password, key or plaintext state (marker strings, scanned as text).
// node test/support.unit.ts
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FileJournalStore, keyOf } from '../src/journal.ts';
import { entryInfo } from '../src/core/types.ts';
import { sideKey } from '../src/core/types.ts';
import { SUPPORT_SCHEMA, validate, buildBundle, findSecrets, type VaultProbe } from '../support/schema.ts';
import { collectBundle } from '../support/bundle.ts';
import { browserBundle } from '../support/browser.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const PW = 'correct horse battery';
const M = ['PRIVATE-MARKER-7f3a', 'SK-MARKER-91bc', 'SEED-MARKER-55de', PW];
let checks = 0; const ok = (c: unknown, m: string) => { assert.ok(c, m); checks++; };

ok(JSON.stringify(SUPPORT_SCHEMA) === JSON.stringify(JSON.parse(readFileSync(path.join(here, '../support/schema.json'), 'utf8'))), 'schema.json is SUPPORT_SCHEMA (regenerate with the one-liner in support/README if this fails)');

// --- journal with plaintext state in it
const dir = mkdtempSync(path.join(tmpdir(), 'cg-support-'));
const s = new FileJournalStore(dir, PW);
const mk = (id: string, over: Record<string, unknown>) => ({ contractAddress: 'c0ffee'.repeat(10), circuitId: 'voteCommit', owner: { pid: 4242, host: 'h', run: 'r' }, prevHash: 'p', nextHash: 'n',
  nextPrivateState: { secret: M[0], sk: M[1], seed: M[2], n: 5n }, createdAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z', key: keyOf('c', id), privateStateId: id, id, ...over } as any);
await s.create(mk('pend0001', { phase: 'submitted', txIds: ['11'.repeat(32)], ttl: new Date(Date.now() + 3600e3).toISOString(), network: 'aa'.repeat(32) }));
await s.create(mk('bilt0001', { phase: 'built' }));
await new FileJournalStore(dir, 'another password 123').create(mk('unrd0001', { phase: 'submitted', txIds: ['22'.repeat(32)] }));

// --- A: CLI producer, no vault
const cli = await collectBundle({ journalDir: dir, password: PW, now: new Date('2026-12-21T00:00:00Z') });
ok(validate(cli).length === 0, `cli validates: ${validate(cli)}`);
ok(cli.entries.length === 2 && (cli.unreadable as any[]).length === 1, 'cli: 2 pending EntryInfo + 1 unreadable');
ok(!('vault' in cli), 'no vault section without a probe');
ok(!JSON.stringify(cli).includes('nextPrivateState'), 'no nextPrivateState key');
const cliText = JSON.stringify(cli);
ok(findSecrets(cliText, M).length === 0, `cli plaintext scan 0 (${findSecrets(cliText, M)})`);
ok((cli as any).environment.checks.some((c: any) => c.name === 'node'), 'cli: environment checks');

// --- B: CLI producer, vault probe present (interface only; vault is built elsewhere)
const probe: VaultProbe = { generations: async () => [{ id: 'rolling', generation: 7, lineage: 'L1', stateHash: 'ab'.repeat(32) }] };
const withVault = await collectBundle({ journalDir: dir, password: PW, vault: probe });
ok(validate(withVault).length === 0 && (withVault as any).vault.generations[0].generation === 7, 'vault section with generation numbers validates');
const badVault = await collectBundle({ journalDir: dir, password: PW, vault: { generations: async () => { throw new Error('boom'); } } });
ok(validate(badVault).length === 0 && (badVault as any).vault.present === true, 'unreadable vault is reported, not thrown');

// --- I565: every field the guard shows of an entry is in the bundle (or is named here as left out), and "try again" stays apart from "damaged"
{
  const full: any = mk('all00001', { phase: 'built', ttl: 't', network: 'n', origin: 'o', scope: 's', era: 'v9', refused: 'r', refusedBy: 'node', slot: 'k', resent: 1, noResend: 't', passedBy: 'x', landed: 't', mayCancel: true, cancelled: 't', pressedAt: 't', carriedTx: 'beef', txIds: ['1'], passedRefused: ['2'] }), info = entryInfo(full);
  const b = buildBundle({ producer: 'browser', version: { callGuard: '1' }, network: { source: 'journal' }, entries: [info], unreadable: [{ key: 'k', error: 'EIO', retry: true }, { key: 'l', error: 'damaged' }], checks: [] });
  assert.deepEqual(b.entries[0], JSON.parse(JSON.stringify(info)), 'the whole of EntryInfo'); checks++; assert.deepEqual((b as any).unreadable, [{ key: 'k', error: 'EIO', retry: true }, { key: 'l', error: 'damaged' }]); checks++;
}

// --- B2: an entry sent again whose resend the wallet refused (I47): `resent` and `noResend` are in the bundle, the tx bytes and the state are not
{
  const d2 = mkdtempSync(path.join(tmpdir(), 'cg-support-')); const at = '2026-12-23T00:00:00.000Z'; const bytes = 'deadbeef'.repeat(8);
  await new FileJournalStore(d2, PW).create(mk('rsnt0001', { phase: 'submitted', txIds: ['33'.repeat(32)], ttl: at, tx: bytes, resent: 2, noResend: at }));
  const b = await collectBundle({ journalDir: d2, password: PW }); const text = JSON.stringify(b); const e = b.entries[0];
  ok(validate(b).length === 0 && e.resent === 2 && e.noResend === at, 'resent and noResend are in the bundle');
  ok(!('tx' in e) && !text.includes(bytes) && findSecrets(text, M).length === 0, 'no tx bytes, no marker beside them');
  const full = buildBundle({ producer: 'browser', version: { callGuard: '1' }, network: { source: 'journal' }, entries: [mk('rsnt0001', { phase: 'submitted', tx: bytes, resent: 2, noResend: at })], checks: [], secrets: [...M, bytes] });
  ok(full.entries[0].noResend === at && full.entries[0].resent === 2 && !('tx' in full.entries[0]), 'a full JournalEntry given by mistake: the same fields, no tx bytes');
  ok(validate({ ...b, entries: [{ ...e, resent: 'x' }] }).length > 0 && validate({ ...b, entries: [{ ...e, noResend: { message: 'x' } }] }).length > 0, 'resent is a count, noResend a string');
}

// --- B3: what explains a double landing (I35 S8) and which chain it was (I14) is in the bundle; the request fingerprint (I50) never is
{
  const d3 = mkdtempSync(path.join(tmpdir(), 'cg-support-')); const at = '2026-12-23T00:00:00.000Z'; const st = new FileJournalStore(d3, PW); const req = `${'5a'.repeat(32)}.${'c3'.repeat(32)}`;
  const slot = keyOf('c', 'dbl00001'); const later = mk('dbl00001', { phase: 'submitted', txIds: ['44'.repeat(32)], ttl: at, origin: 'bb'.repeat(32), passedRefused: ['old00001'], req });
  const old = { ...mk('dbl00001', { phase: 'submitted', txIds: ['55'.repeat(32)], ttl: at, origin: 'bb'.repeat(32), refused: at, slot, passedBy: 'dbl00001', req }), id: 'old00001', key: sideKey(slot, 'old00001') };
  const mark = mk('mark0001', { phase: 'submitted', txIds: ['66'.repeat(32)], ttl: at, refused: '', landed: at, req }); delete mark.nextPrivateState;
  for (const e of [later, old, mark]) await st.create(e);
  const b = await collectBundle({ journalDir: d3, password: PW }); const text = JSON.stringify(b); const by = (id: string) => b.entries.find((e) => e.id === id)!;
  ok(validate(b).length === 0 && by('dbl00001').origin === 'bb'.repeat(32) && by('old00001').slot === slot && by('old00001').passedBy === 'dbl00001', 'origin, slot and passedBy are in the bundle');
  assert.deepEqual(by('dbl00001').passedRefused, ['old00001']); checks++;
  ok(by('mark0001').landed === at && !('refused' in by('mark0001')), 'a call nobody refused does not read as refused (I50 marker)');
  const full = buildBundle({ producer: 'browser', version: { callGuard: '1' }, network: { source: 'journal' }, entries: [later, old, mark], checks: [], secrets: [...M, req, '5a'.repeat(32), 'c3'.repeat(32)] });
  ok(!text.includes('"req"') && !text.includes('5a'.repeat(32)) && !text.includes('c3'.repeat(32)) && !('req' in full.entries[0]) && !('refused' in full.entries[2]), 'no request fingerprint, also when a full JournalEntry is given by mistake');
}

// --- C: browser producer (fake window; page data under extra, incl. forbidden keys and the page's journal password)
const g = { isSecureContext: true, indexedDB: {}, crypto: { subtle: {} }, navigator: { userAgent: 'UA-test', locks: {}, storage: { persisted: async () => false, estimate: async () => ({ usage: 1, quota: 2 }) } } };
const pageEntries = [...(await s.list()).entries].map((e) => ({ ...e })); // a full JournalEntry slipped in by mistake: allow-list drops the state
const br = await browserBundle({ g, callGuardVersion: '0.1.1-rc1', build: 'sha256 x', networkId: 'preview', indexer: 'https://i/api', entries: pageEntries, secrets: M,
  extra: { wallet: { rdns: 'io.lace.wallet' }, coinKey: 'pub', snapshot: { password: M[3], match: true }, log: [{ kind: 'x', sk: M[1], nested: { seed: M[2], ok: 1 } }], calls: [{ call: 'c1', big: 3n }] },
  now: new Date('2026-12-21T00:00:00Z') });
ok(validate(br).length === 0, `browser validates: ${validate(br)}`);
const brText = JSON.stringify(br);
ok(findSecrets(brText, M).length === 0, `browser plaintext scan 0 (${findSecrets(brText, M)})`);
ok((br as any).redactions === 3 && brText.includes('"ok":1'), 'forbidden keys dropped (3), other data kept');
ok((br as any).entries.length === 2 && !brText.includes('nextPrivateState'), 'browser: entries are EntryInfo');
ok((br as any).environment.checks.find((c: any) => c.name === 'storage-persisted').status === 'warn', 'browser checks: storage not persisted -> warn');

// --- same schema: same top-level keys, same validator, both ids
ok(cli.format === br.format && cli.format === SUPPORT_SCHEMA.$id, 'one format id');
ok(['version', 'network', 'entries', 'unreadable', 'environment'].every((k) => k in cli && k in br), 'both carry the same required sections');

// --- negative: the validator and builder do refuse
ok(validate({ ...cli, producer: 'x' }).length > 0, 'bad producer rejected');
ok(validate({ ...cli, entries: [{ ...(cli.entries[0]), nextPrivateState: 1 }] }).some((e) => e.includes('nextPrivateState')), 'entry with nextPrivateState rejected by schema');
ok(validate({ ...cli, password: PW }).length > 0, 'unknown top-level key rejected');
assert.throws(() => buildBundle({ producer: 'cli', version: { callGuard: '1' }, network: { source: 'journal' }, entries: [], checks: [{ name: 'x', status: 'ok', detail: `leak ${M[0]}` }], secrets: M }), /forbidden string/); checks++;
assert.throws(() => buildBundle({ producer: 'cli', version: { callGuard: '1' }, network: { source: 'journal' }, entries: [], checks: [{ name: 'x', status: 'meh' as any, detail: '' }] }), /does not match/); checks++;

// --- what else could be a secret: the login or the key in the indexer's address (also in the words of the error), a password with a quote in it
{
  const url = 'http://user:S3CRET-TOKEN@127.0.0.1:9/api/v4/graphql?apikey=S3CRET-KEY#S3CRET-END', b = await collectBundle({ journalDir: dir, password: PW, indexer: url }), text = JSON.stringify(b);
  ok(!text.includes('S3CRET') && !text.includes('user:') && (b as any).network.indexer === 'http://127.0.0.1:9/api/v4/graphql', `no login, no query: ${JSON.stringify((b as any).network)}`);
  const w = await browserBundle({ g: globalThis, callGuardVersion: 'x', entries: [], indexer: url }); ok((w as any).network.indexer === 'http://127.0.0.1:9/api/v4/graphql', 'the same from the page');
  const plain = await collectBundle({ journalDir: dir, password: PW, indexer: 'http://127.0.0.1:9/api' }); ok((plain as any).network.indexer === 'http://127.0.0.1:9/api', 'an address without them stays as it is');
  for (const pw of ['a "quoted" password 1', 'back\\slash password 1']) assert.throws(() => buildBundle({ producer: 'cli', version: { callGuard: '1' }, network: { source: 'journal' }, entries: [], checks: [], extra: { config: { journalPass: pw } }, secrets: [pw] }), /forbidden string/, pw); checks++;
}

// --- I641, I642: what the bundle says of Node is what package.json says; a read that failed is no "missing"; lists that are empty because nobody looked say so
{
  const real = process.versions.node, node = async (v: string) => { Object.defineProperty(process.versions, 'node', { value: v, configurable: true, enumerable: true }); try { return ((await collectBundle({ journalDir: dir, password: PW })) as any).environment.checks.find((c: any) => c.name === 'node').status; } finally { Object.defineProperty(process.versions, 'node', { value: real, configurable: true, enumerable: true }); } };
  assert.equal(JSON.parse(readFileSync(path.join(here, '../package.json'), 'utf8')).engines.node, '>=22.18'); assert.deepEqual(await Promise.all(['20.19.0', '22.3.0', '22.17.9'].map(async (v) => node(v))), ['fail', 'fail', 'fail']); for (const v of ['22.18.0', '22.21.1', '24.0.0']) assert.equal(await node(v), 'ok', v); checks += 3;
  const at = (b: any, name: string) => b.environment.checks.find((c: any) => c.name === name), base = mkdtempSync(path.join(tmpdir(), 'cg-support-')), loop = path.join(base, 'loop'), file = path.join(base, 'file'), of = (journalDir: string, password = PW) => collectBundle({ journalDir, password }) as any; symlinkSync(loop, loop); writeFileSync(file, 'x');
  const l = await of(loop); assert.deepEqual([at(l, 'journal-folder').status, at(l, 'journal-folder').detail], ['unknown', 'could not be read (ELOOP)']); assert.match(l.entriesNotRead, /ELOOP/);
  assert.match(at(await of(path.join(base, 'none')), 'journal-folder').detail, /^missing/); assert.equal(at(await of(file), 'journal-folder').detail, 'not a folder'); checks += 4;
  assert.match((await of(dir, 'tiny pw 1')).entriesNotRead, /fewer than 12/); assert.match((await of(path.join(base, 'none'))).entriesNotRead, /no journal folder/); assert.ok(!('entriesNotRead' in cli)); checks += 3;
  const d4 = mkdtempSync(path.join(tmpdir(), 'cg-support-')); assert.match((await of(d4)).entriesNotRead, /no salt/); mkdirSync(path.join(d4, 'salt')); const s4 = await of(d4); assert.deepEqual([at(s4, 'journal-salt').status, validate(s4)], ['unknown', []]); assert.match(s4.entriesNotRead, /EISDIR/); checks += 3;
  const doctor = (...a: string[]) => spawnSync(process.execPath, ['--no-warnings', path.join(here, '../bin/call-guard.ts'), 'doctor', '--journal', ...a], { env: { ...process.env, CALL_GUARD_PASSWORD: PW }, encoding: 'utf8' }), d = doctor(loop), o = doctor(d4, '--bundle', '--out', path.join(base, 'b.json'));
  assert.ok(d.status === 1 && /could not be read \(ELOOP\)/.test(d.stderr), d.stderr); assert.ok(o.status === 0 && /was not read/.test(o.stdout) && !/0 entries/.test(o.stdout), o.stdout + o.stderr); checks += 2;
}

// --- end to end: the CLI script writes a file that validates and is clean
const outFile = path.join(dir, 'bundle.json');
const r = spawnSync(process.execPath, [path.join(here, '../support/cli.ts'), '--journal', dir, '--out', outFile], { env: { ...process.env, CALL_GUARD_PASSWORD: PW }, encoding: 'utf8' });
ok(r.status === 0, `cli.ts exit ${r.status}: ${r.stderr}`);
const file = readFileSync(outFile, 'utf8');
ok(validate(JSON.parse(file)).length === 0 && findSecrets(file, M).length === 0, 'file from support/cli.ts validates, scan 0');
const noPw = spawnSync(process.execPath, [path.join(here, '../support/cli.ts'), '--journal', dir], { env: { ...process.env, CALL_GUARD_PASSWORD: '' }, encoding: 'utf8' });
ok(noPw.status === 2, 'no password -> usage, exit 2');

console.log(`support.unit: ${checks} checks passed. A3: cli+browser validate against ${SUPPORT_SCHEMA.$id}; plaintext scan 0 over ${M.length} markers (cli ${cliText.length} B, browser ${brText.length} B)`);
