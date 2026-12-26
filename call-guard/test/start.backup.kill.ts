// The start path's backup across a SIGKILL (I51-I53), on disk storage (classic-level, file journal, chain in a file), with the
// real number of key derivation rounds. A child process is one page; it kills itself at the nth run of a step, or the parent
// kills it at a random moment. Then the page is opened again.
//   backup   device A, two contracts, one of them in the middle of a call. Killed anywhere in makeBackup(): nothing stored is lost,
//            and a file that was handed out opens with the code the device shows from then on
//   restore  device B, empty: the file made in the middle of that call (landed since). Killed anywhere in restoreBackup():
//            the next start says restore-unfinished, or everything is there; join() never asks "are you new?"; the same file
//            again finishes; both states and both signing keys are there, the interrupted call is saved once, the code is A's
//   node test/start.backup.kill.ts [--random N]      (default 6 random moments each, besides every step)
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';
import { startCallGuard } from '../start/index.ts';
import { FileJournalStore, nodeLiveness } from '../src/index.ts';
import { memoryLocks } from '../vault/index.ts';
import { ADDR, PSID, PW, fileWorld, edit, fakeChain, fakeProviders, fakeSdk, fakeFind, type Hooks, rawVault } from './start.fixture.ts';

const ADDR2 = 'b2'.repeat(32), SPECS = [ADDR, ADDR2].map((contractAddress) => ({ contractAddress, privateStateId: PSID, compiledContract: {} }));
const key = (n: string) => ({ tag: 'schnorr', value: n.repeat(32) });

async function open(dir: string, dev: 'a' | 'b', hooks: Hooks = {}) {
  const io = fileWorld(path.join(dir, 'chain.json')); const notices: (string | null)[] = [];
  const cg = await startCallGuard({ backup: 'remind', providers: fakeProviders(io, hooks), name: 'kill-dapp', indexerUri: 'http://indexer.test', lang: 'en', onBackup: (a) => notices.push(a?.code ?? null) }, {
    journal: new FileJournalStore(path.join(dir, dev, 'journal'), PW), liveness: nodeLiveness(), locks: memoryLocks(),
    levelFactory: (name: string) => new ClassicLevel(path.join(dir, dev, 'level', name), { createIfMissing: true }),
    password: () => PW, chain: fakeChain(io), sdk: fakeSdk(io, hooks), find: fakeFind({ n: 0 }, key(dev === 'a' ? 'fa' : 'fb')), timing: { waitMs: 60, pollMs: 5, ttlMarginMs: 1_000, watchMinMs: 60_000 },
  });
  return { cg, io, notices };
}
type Cg = Awaited<ReturnType<typeof open>>['cg'];
const values = async (cg: Cg) => Promise.all([ADDR, ADDR2].map(async (a) => [((await cg.vault.forContract(a).get(PSID)) as any)?.votes ?? null, ((await cg.vault.getSigningKey(a)) as any)?.value.slice(0, 2) ?? null]));

// ---------------------------------------------------------------- child
const [mode, dir, step, nthS] = process.argv.slice(2);
if (mode === 'setup') {
  const { cg, io } = await open(dir, 'a');
  for (const s of SPECS) assert.ok((await cg.joinAsNew(s, { votes: 0, secret: 's' })).ok);
  edit(io, (w) => { w.landOnSubmit = false; }); const j = await cg.join(SPECS[0]); assert.ok(j.ok); const r = await j.contract.callTx.vote('yes'); assert.equal(r.ok, false);
  cg.stop(); process.exit(0);
}
if (mode === 'backup' || mode === 'restore') {
  const { cg } = await open(dir, mode === 'backup' ? 'a' : 'b'); const counts: Record<string, number> = {}; const nth = Number(nthS);
  const hit = (s: string) => { counts[s] = (counts[s] ?? 0) + 1; if (s === step && counts[s] === nth) process.kill(process.pid, 'SIGKILL'); };
  const around = (o: any, k: string, name = k) => { const f = o[k].bind(o); o[k] = async (...a: unknown[]) => { hit(`${name}:before`); const r = await f(...a); hit(`${name}:after`); return r; }; };
  const record = cg.vault.record.bind(cg.vault); rawVault(cg.vault).record = async (n: string, fn?: any) => { if (!fn) return record(n); hit('record:before'); const r = await record(n, fn); hit('record:after'); return r; };
  for (const k of ['importRecord', 'importSigningKeyRecord', 'list']) around(cg.vault, k);
  for (const k of ['open', 'reconcile']) around(cg.guard, k);
  process.stdout.write('BEGIN\n');
  if (mode === 'backup') { const b = await cg.makeBackup(); hit('made'); assert.ok(b.ok); writeFileSync(path.join(dir, 'file.tmp'), JSON.stringify({ text: await b.file.text(), code: b.code })); cpSync(path.join(dir, 'file.tmp'), path.join(dir, 'file.json')); hit('saved'); }
  else { const f = JSON.parse(readFileSync(path.join(dir, 'file.json'), 'utf8')); const r = await cg.restoreBackup(f.text, f.code); assert.equal(r.advice.code, 'restored'); hit('done'); }
  process.stdout.write(`COUNTS ${JSON.stringify(counts)}\n`); cg.stop(); process.exit(0);
}

// ---------------------------------------------------------------- parent
const self = fileURLToPath(import.meta.url), RANDOM = Number(process.argv[process.argv.indexOf('--random') + 1] || 6) || 6;
const run = (...a: string[]) => spawnSync(process.execPath, [self, ...a], { encoding: 'utf8', timeout: 120_000 });
/** Kills the child `ms` after it began. */
const killAt = (m: string, d: string, ms: number) => new Promise<boolean>((done) => { const c = spawn(process.execPath, [self, m, d, 'none', '0'], { stdio: ['ignore', 'pipe', 'ignore'] }); c.stdout.on('data', (x) => { if (String(x).includes('BEGIN')) setTimeout(() => c.kill('SIGKILL'), ms); }); c.on('exit', (_c, sig) => done(sig === 'SIGKILL')); });
const temp: string[] = []; const fresh = (from?: string) => { const d = mkdtempSync(path.join(tmpdir(), 'cg-start-backup-')); temp.push(d); if (from) cpSync(from, d, { recursive: true }); return d; };
const t0 = performance.now();
try {
  const base = fresh(); const s = run('setup', base); assert.equal(s.status, 0, s.stderr);
  const stepsOf = (m: string, d: string) => { const t = performance.now(), r = run(m, d, 'none', '0'); assert.equal(r.status, 0, r.stderr); return { ms: performance.now() - t, points: Object.entries(JSON.parse(r.stdout.split('COUNTS ')[1]) as Record<string, number>).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => [k, i + 1] as const)) }; };

  // ---- backup
  const dryA = fresh(base), sa = stepsOf('backup', dryA); let kills = 0, handed = 0, codes = 0;
  const afterBackup = async (d: string, what: string) => {
    const { cg } = await open(d, 'a'); assert.deepEqual(await values(cg), [[0, 'fa'], [0, 'fa']], what); assert.equal(cg.recovered.length, 1, `${what}: the open call is still there`);
    const b = await cg.makeBackup(); assert.ok(b.ok, `${what}: ${b.advice.code}`);
    if (b.ok && existsSync(path.join(d, 'file.json'))) { handed++; const f = JSON.parse(readFileSync(path.join(d, 'file.json'), 'utf8')); assert.equal(f.code, b.code, `${what}: the handed-out file's code`); const r = await cg.restoreBackup(f.text, b.code); assert.equal(r.advice.code, 'restored', `${what}: it opens with the code shown now`); }
    codes++; cg.stop();
  };
  for (const [st, n] of sa.points) { const d = fresh(base); const r = run('backup', d, st, String(n)); if (r.status === 0 && n > 1) { rmSync(d, { recursive: true, force: true }); continue; } /* the note of the file handed out comes a task later: this run ended before it */ assert.equal(r.signal, 'SIGKILL', `backup ${st}#${n}: ${r.stderr}`); kills++; await afterBackup(d, `backup ${st}#${n}`); rmSync(d, { recursive: true, force: true }); }
  let random = 0; for (let i = 0; i < RANDOM; i++) { const d = fresh(base); if (await killAt('backup', d, Math.round(1_500 * (i + Math.random()) / RANDOM))) random++; await afterBackup(d, `backup, a random moment (${i})`); rmSync(d, { recursive: true, force: true }); }
  console.log(`ok I51/I52: makeBackup() killed at ${kills} steps (${[...new Set(sa.points.map((p) => p[0]))].join(', ')}) and ${random} random moments: states, keys and the open call are all there each time, a new file is made, and ${handed} files that had been handed out open with the code the device shows afterwards (${codes} reopened)`);

  // ---- restore: the block has come, A is gone
  const io = fileWorld(path.join(dryA, 'chain.json')); edit(io, (w) => { for (const id of Object.keys(w.mempool)) w.landed[id] = 7; w.mempool = {}; w.landOnSubmit = true; });
  const file = JSON.parse(readFileSync(path.join(dryA, 'file.json'), 'utf8'));
  const sb = stepsOf('restore', fresh(dryA)); let unfinished = 0, whole = 0, kills2 = 0, random2 = 0; const words: Record<string, number> = {};
  const afterRestore = async (d: string, what: string) => {
    let { cg, notices } = await open(d, 'b'); const v = await values(cg), full = JSON.stringify(v) === JSON.stringify([[1, 'fa'], [0, 'fa']]);
    const j = await cg.join(SPECS[0]); for (let i = 0; i < 100 && !notices.length; i++) await new Promise((x) => setTimeout(x, 5));
    const begun = !!(await cg.vault.record<any>('backup'))?.restoring, any = v.flat().some((x) => x !== null) || cg.recovered.length > 0;
    if (begun) { unfinished++; assert.equal(notices.at(-1), 'restore-unfinished', what); if (!j.ok) assert.equal(j.advice.code, 'restore-unfinished', what); } else { assert.ok(full || !any, `${what}: something of the backup is here and nobody says so: ${JSON.stringify(v)}`); if (!j.ok) assert.equal(j.advice.code, 'state-missing', what); if (full) whole++; }
    for (const r of cg.recovered) { words[r.advice.code] = (words[r.advice.code] ?? 0) + 1; assert.ok(['saved', 'restore-unfinished'].includes(r.advice.code), `${what}: recovered says ${r.advice.code}`); }
    const r = await cg.restoreBackup(file.text, file.code); assert.ok(r.ok, `${what}: the same file again: ${r.advice.code} ${JSON.stringify(r.report?.rows.map((x) => [x.verdict, x.outcome]))} ${String(r.error)}`);
    assert.deepEqual(await values(cg), [[1, 'fa'], [0, 'fa']], `${what}: both states, both keys, the interrupted call counted once`); assert.equal((await cg.guard.pending()).entries.filter((e) => e.landed === undefined).length, 0, what);
    const b = await cg.makeBackup(); assert.ok(b.ok && b.code === file.code, `${what}: the code went along`); assert.equal((await cg.vault.record<any>('backup')).restoring, undefined, what); cg.stop();
  };
  for (const [st, n] of sb.points) { const d = fresh(dryA); const r = run('restore', d, st, String(n)); assert.equal(r.signal, 'SIGKILL', `restore ${st}#${n}: ${r.stderr}`); kills2++; await afterRestore(d, `restore ${st}#${n}`); rmSync(d, { recursive: true, force: true }); }
  for (let i = 0; i < RANDOM; i++) { const d = fresh(dryA); if (await killAt('restore', d, Math.round(900 * (i + Math.random()) / RANDOM))) random2++; await afterRestore(d, `restore, a random moment (${i})`); rmSync(d, { recursive: true, force: true }); }
  assert.ok(unfinished > 0 && whole > 0, 'both kinds were seen');
  console.log(`ok I53: restoreBackup() killed at ${kills2} steps (${[...new Set(sb.points.map((p) => p[0]))].join(', ')}) and ${random2} random moments: ${unfinished} said restore-unfinished at the next start, the others held nothing or everything; the same file again finished every time (2 states, 2 signing keys, the interrupted call once, the code of the first device); words of recovered: ${JSON.stringify(words)}`);
  console.log(`start backup kill: 2 ok (${((performance.now() - t0) / 1000).toFixed(0)} s; no landed call lost, none counted twice)`);
} finally { for (const d of temp) rmSync(d, { recursive: true, force: true }); }
