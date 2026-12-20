// Build dist/ (JS + .d.ts) so the package runs from node_modules (Node refuses to strip types there).
// node test/pack/build.mjs   -> dist/src/*.js, dist/src/*.d.ts, dist/bin/call-guard.js (shebang kept, chmod +x)
// node test/pack/build.mjs --pack [dir]   also `npm pack` into dir (default: the package root) and print
//   `TGZ <path>` and `SHA256 <hex>` (the tgz the devnet E2E bundles: CG_TGZ=<path> node test/browser-devnet/run.ts)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { rmSync, chmodSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
rmSync(join(root, 'dist'), { recursive: true, force: true });
const tsc = join(root, 'node_modules/.bin/tsc');
execFileSync(tsc, ['-p', join(root, 'test/pack/tsconfig.build.json')], { stdio: 'inherit', cwd: root });
const bin = join(root, 'dist/bin/call-guard.js');
if (!existsSync(bin)) throw new Error('build produced no dist/bin/call-guard.js');
chmodSync(bin, 0o755);
console.log('built dist/');
const i = process.argv.indexOf('--pack');
if (i >= 0) {
  const dest = resolve(process.argv[i + 1] ?? root); mkdirSync(dest, { recursive: true });
  // --ignore-scripts: prepack would run this build again; dist/ is fresh from the lines above.
  const out = execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', dest], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  const tgz = join(dest, JSON.parse(out.slice(out.indexOf('[')))[0].filename);
  console.log(`TGZ ${tgz}`);
  console.log(`SHA256 ${createHash('sha256').update(readFileSync(tgz)).digest('hex')}`);
}
