// Pack + install smoke (M5, C17): build, `npm pack`, install the tarball into a fresh folder, and
//   - run the "Try it without the SDK" example extracted from docs/TRY.en.md: cut -> rerun (stored) -> call;
//   - import every entry point of package.json "exports" from the installed package;
//   - walk the installed dist/ import graph of ".": no lab/ audit/ ui/ flow/ support/ bin/ file is reachable;
//   - run the one CLI: npx call-guard audit <fixture>, lab --runs 1 (a few scenes; fake and kill runners), doctor, doctor --bundle.
//   node test/pack/smoke.mjs        (exit 1 on any mismatch; prints the resolved midnight-js versions)
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const work = mkdtempSync(join(tmpdir(), 'call-guard-smoke-'));
const packDir = join(work, 'pack'), app = join(work, 'app');
execFileSync('mkdir', ['-p', packDir, app]);

// 1) pack (prepack builds dist/)
const out = execFileSync(npm, ['pack', '--json', '--pack-destination', packDir], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const tgz = join(packDir, JSON.parse(out.slice(out.indexOf('[')))[0].filename);
assert.ok(existsSync(tgz), `no tarball at ${tgz}`);
console.log(`packed ${tgz}`);
// what an app has no use for: the subjects and the results of our own evaluation (docs/gate3, lab/t0, lab/t3)
const shipped = JSON.parse(out.slice(out.indexOf('[')))[0].files.map((f) => f.path), ours = shipped.filter((f) => /^dist\/(docs|lab\/t0|lab\/t3|lab\/subjects\/t3)\//.test(f)); assert.deepEqual(ours, [], 'evaluation files in the package');

// 2) install into a fresh folder (npm installs the peer dependencies too)
writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'smoke-app', private: true, type: 'module' }));
execFileSync(npm, ['install', '--no-audit', '--no-fund', tgz], { cwd: app, stdio: 'inherit' });
// ./vault and ./portable need the optional peer (the official Level store); an app that uses them installs it
execFileSync(npm, ['install', '--no-audit', '--no-fund', '@midnightntwrk/midnight-js-level-private-state-provider@^6.0.0'], { cwd: app, stdio: 'inherit' });
for (const p of ['@proof-kit/call-guard', '@midnightntwrk/midnight-js-contracts', '@midnightntwrk/ledger-v9']) {
  const f = join(app, 'node_modules', p, 'package.json');
  console.log(`installed ${p}@${existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')).version : '(not installed)'}`);
}

// 3) the docs/TRY.en.md example, verbatim
const guide = readFileSync(join(root, 'docs', 'TRY.en.md'), 'utf8');
const sec = guide.indexOf('## Try it without the SDK');
assert.ok(sec >= 0, 'docs/TRY.en.md has no "## Try it without the SDK" section');
const m = /```js\n([\s\S]*?)```/.exec(guide.slice(sec));
assert.ok(m, 'no ```js block in that section');
writeFileSync(join(app, 'try-call-guard.mjs'), m[1]);

const run = (mode) => {
  const r = spawnSync(process.execPath, ['try-call-guard.mjs', ...(mode ? [mode] : [])], { cwd: app, encoding: 'utf8' });
  console.log(`$ node try-call-guard.mjs${mode ? ' ' + mode : ''}\n${r.stdout}${r.stderr}(exit ${r.status})`);
  return r;
};
const cut = run('cut');
assert.equal(cut.status, 1, 'cut: expected exit 1');
assert.match(cut.stdout, /node accepted the tx/);
const rerun = run();
assert.equal(rerun.status, 0);
assert.match(rerun.stdout, /reconcile: stored \(landed in block 1; saved; tell the user/);
assert.match(rerun.stdout, /private state: \{ votes: 1 \} \/ journal: 0 entries/);
const call = run('call');
assert.equal(call.status, 0);
assert.match(call.stdout, /status: 'SucceedEntirely'/);
assert.match(call.stdout, /private state: \{ votes: 2 \} \/ journal: 0 entries/);
console.log('ok pack smoke: tarball installs; docs/TRY.en.md example gives cut -> stored (votes 1) -> call (votes 2)');

// 4) every entry point imports from the installed package (vault/portable: added here when they are exported)
const pkgDir = join(app, 'node_modules', '@proof-kit', 'call-guard');
const pkgJson = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
const ENTRIES = Object.keys(pkgJson.exports).filter((k) => k !== './package.json');
const WANT = { '.': 'createCallGuard', './seal': 'encode', './browser': 'createCallGuard', './flow': 'createFlow', './ui': 'stepCall', './support/schema': 'buildBundle', './vault': 'createVault', './portable': 'exportBackup', './start': 'startCallGuard', './start/node': 'startCallGuardNode' };
for (const k of Object.keys(WANT)) assert.ok(ENTRIES.includes(k), `package.json exports has no ${k}`);
for (const k of ENTRIES) {
  const spec = k === '.' ? '@proof-kit/call-guard' : `@proof-kit/call-guard/${k.slice(2)}`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `const m = await import(${JSON.stringify(spec)}); console.log(Object.keys(m).sort().join(','))`], { cwd: app, encoding: 'utf8' });
  assert.equal(r.status, 0, `import ${spec} failed:\n${r.stderr}`);
  const keys = r.stdout.trim().split(',').filter(Boolean);
  if (WANT[k]) assert.ok(keys.includes(WANT[k]), `${spec} exports no ${WANT[k]} (has ${keys.join(', ')})`);
  console.log(`import ${spec}: ok (${keys.length} exports${WANT[k] ? `, ${WANT[k]} among them` : ''})`);
}

// 5) importing "." reaches no CLI-only code: walk relative static and literal dynamic imports in the installed dist/
const reach = (entry) => {
  const seen = new Set(); const todo = [entry];
  while (todo.length) {
    const f = todo.pop(); if (seen.has(f)) continue; seen.add(f);
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"](\.{1,2}\/[^'"]+)['"]/g)) todo.push(resolve(dirname(f), m[1]));
  }
  return [...seen].map((f) => relative(join(pkgDir, 'dist'), f));
};
for (const [k, file, banned] of [['.', 'src/index.js', /^(lab|audit|ui|flow|support|bin)\//], ['./browser', 'src/browser.js', /^(lab|audit|ui|flow|support|bin)\//], ['./ui', 'ui/core/index.js', /^(lab|audit|flow|support|bin)\//]]) {
  const files = reach(join(pkgDir, 'dist', file));
  const bad = files.filter((f) => banned.test(f));
  assert.deepEqual(bad, [], `${k} reaches ${bad.join(', ')}`);
  console.log(`import graph ${k}: ${files.length} files in dist/, none under ${banned.source.slice(2, -3).split('|').join(' ')}`);
}

// 6) the one CLI, through npx from the installed package
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const cli = (args, env = {}) => {
  const r = spawnSync(npx, ['--no-install', 'call-guard', ...args], { cwd: app, encoding: 'utf8', env: { ...process.env, ...env } });
  const all = `${r.stdout}${r.stderr}`;
  console.log(`$ npx call-guard ${args.join(' ')}  (exit ${r.status})\n${all.trim().split('\n').slice(-4).map((l) => `  ${l}`).join('\n')}`);
  return { ...r, all };
};
const help = cli(['--help']);
assert.equal(help.status, 0); assert.match(help.stdout, /call-guard doctor --journal/); assert.match(help.stdout, /call-guard audit <folder>/); assert.match(help.stdout, /call-guard lab/);

const fixture = join(root, 'audit', 'fixtures', 'no-private-state');
const au = cli(['audit', fixture]);
assert.equal(au.status, 0, au.all); assert.match(au.stdout, /call-guard audit: /); assert.match(au.stdout, /필요 없음/);
const auj = cli(['audit', fixture, '--json']);
assert.equal(auj.status, 0, auj.all); assert.equal(JSON.parse(auj.stdout).notNeeded, true);

const labOut = join(work, 'lab-report');
const lab = cli(['lab', '--runs', '1', '--scenes', 'baseline,cut-before-submit,cut-after-submit,network-restart', '--out', labOut, '--quiet']);
assert.equal(lab.status, 0, lab.all);
assert.match(lab.stdout, /red 0, not-run 0/);
for (const f of ['report.json', 'report.html', 'runs.jsonl']) assert.ok(existsSync(join(labOut, f)), `lab wrote no ${f}`);
assert.equal(JSON.parse(readFileSync(join(labOut, 'report.json'), 'utf8')).plaintext.hits, 0);
// the kill runner forks dist/lab/runners/node-child.js from the installed package
const labKill = cli(['lab', '--runner', 'kill', '--runs', '1', '--scenes', 'cut-after-submit', '--out', join(work, 'lab-kill'), '--quiet']);
assert.equal(labKill.status, 0, labKill.all); assert.match(labKill.stdout, /red 0, not-run 0/);
// what the package cannot run says so, with no missing-file error (REPORT §4)
for (const a of [['--runner', 'tab'], ['--runner', 'all'], ['--bench'], ['--mutants']]) {
  const x = cli(['lab', ...a, '--out', join(work, 'lab-repo-only'), '--quiet']);
  assert.equal(x.status, 4, x.all); assert.match(x.all, /runs only from a checkout of the repository/); assert.doesNotMatch(x.all, /ENOENT|Cannot find/);
}

// doctor and doctor --bundle on a journal written by the installed package (one pending entry with a marker in it)
const PW = 'smoke journal password 1', MARK = 'SMOKE-PRIVATE-MARKER-91c2';
const jdir = join(work, 'journal'); mkdirSync(jdir);
const mk = spawnSync(process.execPath, ['--input-type=module', '-e', `
  const { FileJournalStore, keyOf } = await import('@proof-kit/call-guard');
  const s = new FileJournalStore(${JSON.stringify(jdir)}, ${JSON.stringify(PW)});
  const now = new Date().toISOString();
  const ok = await s.create({ id: 'smok0001', key: keyOf('c0ffee', 'ps'), contractAddress: 'c0ffee'.repeat(10), privateStateId: 'ps', circuitId: 'vote',
    owner: { pid: 1, host: 'h', run: 'r' }, phase: 'submitted', txIds: ['11'.repeat(32)], ttl: new Date(Date.now() + 3600e3).toISOString(), network: 'aa'.repeat(32),
    prevHash: 'p', nextHash: 'n', nextPrivateState: { secret: ${JSON.stringify(MARK)} }, createdAt: now, updatedAt: now });
  if (!ok) throw new Error('create refused');`], { cwd: app, encoding: 'utf8' });
assert.equal(mk.status, 0, mk.stderr);
const doc = cli(['doctor', '--journal', jdir], { CALL_GUARD_PASSWORD: PW });
assert.equal(doc.status, 0, doc.all); assert.match(doc.stdout, /1 entry, 0 unreadable/); assert.match(doc.stdout, /not checked: vote on/);
assert.ok(!doc.all.includes(MARK), 'doctor printed private state');
const bundleFile = join(work, 'bundle.json');
const bun = cli(['doctor', '--bundle', '--journal', jdir, '--out', bundleFile], { CALL_GUARD_PASSWORD: PW });
assert.equal(bun.status, 0, bun.all); assert.match(bun.stdout, /wrote .*bundle\.json \(1 entry/);
const btext = readFileSync(bundleFile, 'utf8'); const b = JSON.parse(btext);
assert.equal(b.format, 'call-guard-support/1'); assert.equal(b.entries.length, 1); assert.equal(b.version.callGuard, pkgJson.version); assert.equal(b.entries[0].circuitId, 'vote');
assert.ok(!btext.includes(MARK) && !btext.includes(PW), 'bundle holds the private state or the password');
console.log(`bundle: format ${b.format}, version.callGuard ${b.version.callGuard}, ${b.entries.length} entry, checks ${b.environment.checks.map((c) => `${c.name}=${c.status}`).join(' ')}`);
const bunStdout = cli(['doctor', '--bundle', '--journal', jdir], { CALL_GUARD_PASSWORD: PW });
assert.equal(bunStdout.status, 0); assert.equal(JSON.parse(bunStdout.stdout).entries.length, 1);
console.log(`ok pack smoke: ${ENTRIES.length} entry points import; "." reaches no CLI code; npx call-guard audit / lab --runs 1 / doctor / doctor --bundle work from the tarball`);
