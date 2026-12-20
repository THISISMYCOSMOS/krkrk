// Builds the static M6 Lace test page into test/lace/dist/ (committed, so the user only serves it: no npm, no compactc).
//   node test/lace/build.ts
// 1. `npm pack` call-guard (the final package; prepack builds dist/) and unpack it to test/lace/.build/pkg/; the page
//    imports '@call-guard/browser' from there (tsconfig.json paths), so the page runs the packed code, not src/.
// 2. Bundle page.ts with test/browser-devnet/build.ts (esbuild + the wasm loader), copy the compiled contract
//    (test/lace/contract/rolling = compactc 0.37.0 of test/rolling/rolling.compact) to dist/zk, write build-info.json.
// Needs (build machine only) @midnightntwrk/midnight-js-dapp-connector-proof-provider@6.0.0 in node_modules:
//   npm i --no-save @midnightntwrk/midnight-js-dapp-connector-proof-provider@6.0.0
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { bundle } from '../browser-devnet/build.ts';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, '../..');
const req = createRequire(path.join(root, 'package.json'));
const ver = (p: string) => { try { return JSON.parse(fs.readFileSync(req.resolve(`${p}/package.json`), 'utf8')).version; } catch { return JSON.parse(fs.readFileSync(path.join(root, 'node_modules', p, 'package.json'), 'utf8')).version; } };

const build = path.join(here, '.build'); fs.rmSync(build, { recursive: true, force: true }); fs.mkdirSync(path.join(build, 'pkg'), { recursive: true });
const tgzName = execFileSync('npm', ['pack', '--silent', '--pack-destination', build], { cwd: root, encoding: 'utf8' }).trim().split('\n').pop()!;
const tgz = path.join(build, tgzName);
const packageSha256 = createHash('sha256').update(fs.readFileSync(tgz)).digest('hex');
execFileSync('tar', ['xzf', tgz, '-C', path.join(build, 'pkg')]);
let gitCommit = '?', gitDirty = false;
try { gitCommit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(); gitDirty = execFileSync('git', ['status', '--porcelain', '--', 'src'], { cwd: root, encoding: 'utf8' }).trim() !== ''; } catch { /* no git */ }

const b = await bundle(path.join(here, 'page.ts'));
const dist = path.join(here, 'dist'); fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'wasm'), { recursive: true });
fs.copyFileSync(path.join(here, 'index.html'), path.join(dist, 'index.html'));
fs.writeFileSync(path.join(dist, 'loader.js'), b.loader);
fs.writeFileSync(path.join(dist, 'page.js'), b.js);
for (const [name, file] of b.wasm) fs.copyFileSync(file, path.join(dist, 'wasm', name));
for (const d of ['keys', 'zkir', 'compiler']) fs.cpSync(path.join(here, 'contract/rolling', d), path.join(dist, 'zk', d), { recursive: true });
const info = {
  builtAt: new Date().toISOString(), callGuardVersion: JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version, packageFile: tgzName, packageSha256, gitCommit, gitDirty,
  contract: 'test/rolling/rolling.compact (compactc 0.37.0)',
  deps: Object.fromEntries(['@midnightntwrk/midnight-js-contracts', '@midnightntwrk/midnight-js-dapp-connector-proof-provider', '@midnightntwrk/dapp-connector-api', '@midnightntwrk/ledger-v9', '@midnight-ntwrk/compact-runtime'].map((p) => [p, ver(p)])),
};
fs.writeFileSync(path.join(dist, 'build-info.json'), JSON.stringify(info, null, 2) + '\n');
const bundled = b.inputs.filter((i) => i.includes('.build/pkg/package/dist/src/'));
if (!bundled.length || b.inputs.some((i) => /(^|\/)call-guard\/src\//.test(i) || i.startsWith('src/'))) throw new Error('page must bundle the packed call-guard, not src/');
const size = (p: string) => fs.statSync(p).size;
console.log(`dist/ built: page.js ${(size(path.join(dist, 'page.js')) / 1e6).toFixed(1)} MB, wasm ${[...b.wasm.keys()].join(', ')}`);
console.log(`call-guard ${info.callGuardVersion} ${tgzName} sha256 ${packageSha256} (git ${gitCommit}${gitDirty ? ', src dirty' : ''}); packed modules bundled: ${bundled.length}`);
console.log(JSON.stringify(info.deps));
