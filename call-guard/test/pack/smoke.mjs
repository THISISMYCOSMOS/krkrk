// Pack + install smoke (M5): build, `npm pack`, install the tarball into a fresh folder, and run the
// "Try it without the SDK" example extracted from README.en.md: cut -> rerun (stored) -> call.
//   node test/pack/smoke.mjs        (exit 1 on any mismatch; prints the resolved midnight-js versions)
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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

// 2) install into a fresh folder (npm installs the peer dependencies too)
writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'smoke-app', private: true, type: 'module' }));
execFileSync(npm, ['install', '--no-audit', '--no-fund', tgz], { cwd: app, stdio: 'inherit' });
for (const p of ['@proof-kit/call-guard', '@midnightntwrk/midnight-js-contracts', '@midnightntwrk/ledger-v9']) {
  const f = join(app, 'node_modules', p, 'package.json');
  console.log(`installed ${p}@${existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')).version : '(not installed)'}`);
}

// 3) the README.en.md example, verbatim
const readme = readFileSync(join(root, 'README.en.md'), 'utf8');
const sec = readme.indexOf('## Try it without the SDK');
assert.ok(sec >= 0, 'README.en.md has no "## Try it without the SDK" section');
const m = /```js\n([\s\S]*?)```/.exec(readme.slice(sec));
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
assert.match(rerun.stdout, /reconcile: \[ 'stored \(landed in block 1; saved\)' \]/);
assert.match(rerun.stdout, /private state: \{ votes: 1 \} \/ journal: 0 entries/);
const call = run('call');
assert.equal(call.status, 0);
assert.match(call.stdout, /status: 'SucceedEntirely'/);
assert.match(call.stdout, /private state: \{ votes: 2 \} \/ journal: 0 entries/);
console.log('ok pack smoke: tarball installs; README.en.md example gives cut -> stored (votes 1) -> call (votes 2)');
