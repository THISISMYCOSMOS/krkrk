// Each package entry pulls only its own part of the tree: importing "." (or ./seal, ./browser) must not load
// lab/, audit/, ui/, flow/, support/ or bin/ code; ./ui must not load lab/audit/flow; ./flow may use ui/core;
// ./start loads only the browser guard, the vault and portable (its backup).
// Source-level (esbuild metafile); test/pack/smoke.mjs checks the same on the installed dist/.
//   node test/pack/entry-graph.check.ts
import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// entry -> folders it must never reach
const ENTRIES: Record<string, { file: string; banned: string[] }> = {
  '.': { file: 'src/index.ts', banned: ['lab/', 'audit/', 'ui/', 'flow/', 'support/', 'bin/'] },
  './seal': { file: 'src/seal.ts', banned: ['lab/', 'audit/', 'ui/', 'flow/', 'support/', 'bin/'] },
  './browser': { file: 'src/browser.ts', banned: ['lab/', 'audit/', 'ui/', 'flow/', 'support/', 'bin/'] },
  './flow': { file: 'flow/index.ts', banned: ['lab/', 'audit/', 'support/', 'bin/'] },
  './ui': { file: 'ui/core/index.ts', banned: ['lab/', 'audit/', 'flow/', 'support/', 'bin/'] },
  './support/schema': { file: 'support/schema.ts', banned: ['lab/', 'audit/', 'ui/', 'flow/', 'bin/'] },
  // the start path (apps built by following the official guide): guard (./browser), vault (./vault) and portable (./portable) only
  './start': { file: 'start/index.ts', banned: ['lab/', 'audit/', 'ui/', 'flow/', 'support/', 'bin/', 'src/index.ts', 'src/journal/file.ts', 'src/lock/owner.ts'] },
};
let bad = 0;
for (const [name, e] of Object.entries(ENTRIES)) {
  const r = await build({ absWorkingDir: root, entryPoints: [e.file], bundle: true, platform: 'node', format: 'esm', write: false, packages: 'external', logLevel: 'silent', metafile: true });
  const inputs = Object.keys(r.metafile!.inputs);
  const hit = inputs.filter((i) => e.banned.some((b) => i.startsWith(b)));
  if (hit.length) { bad++; console.error(`entry ${name} (${e.file}) pulls ${hit.join(', ')}`); }
  else console.log(`ok entry ${name}: ${inputs.length} files, none under ${e.banned.join(' ')}`);
}
if (bad) process.exit(1);
