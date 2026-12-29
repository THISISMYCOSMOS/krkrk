// Does chaos.ts see? Known defects are put back one at a time into a copy of the product, and stories are told until one is red. The patches are those of the mutants of the unit files
// (their ids are kept), each a defect that somebody had found by hand or that an invariant forbids. A red story counts only when the same story is green without the plant.
//   node test/stress/plants.ts [--only F7,Z1] [--stories 3000] [--minutes 4] [--seed 100001]
//   node test/stress/plants.ts --node [...] [--with '--devices 1,2']                   the same for the stories over startCallGuardNode() (plants-node.json)
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

interface Plant { id: string; rule: string; name: string; /** What its stories are about, so that they are few: more options of chaos.ts. */ with?: string; patches: { file: string; from: string; to: string }[] }
const PLANTS = JSON.parse(readFileSync(new URL(process.argv.includes('--node') ? './plants-node.json' : './plants.json', import.meta.url), 'utf8')) as Plant[], PKG = resolve(import.meta.dirname, '../..');
const args = process.argv.slice(2), val = (n: string, d: string) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; }, only = val('--only', '').split(',').filter(Boolean), MOST = Number(val('--stories', '3000')), MINUTES = Number(val('--minutes', '30')), SEED = Number(val('--seed', '100001'));
const chaos = (dir: string, ...a: string[]) => spawnSync('node', ['test/stress/chaos.ts', ...(args.includes('--node') ? ['--node'] : []), ...a], { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 28 }).stdout;
let seen = 0; const list = PLANTS.filter((p) => !only.length || only.includes(p.id));
for (const p of list) {
  const dir = mkdtempSync(join(tmpdir(), 'cg-plant-')), t0 = Date.now();
  try {
    for (const f of ['src', 'start', 'portable', 'vault', 'support', 'package.json']) cpSync(join(PKG, f), join(dir, f), { recursive: true }); cpSync(join(PKG, 'test'), join(dir, 'test'), { recursive: true, filter: (s) => !/\/test\/(logs|lab|browser|lace|devnet|trials)(\/|$)/.test(s) }); symlinkSync(join(PKG, 'node_modules'), join(dir, 'node_modules'), 'dir');
    for (const { file, from, to } of p.patches) { const at = join(dir, file), text = readFileSync(at, 'utf8'); if (text.split(from).length !== 2) throw new Error(`${p.id}: the text to replace in ${file} is there ${text.split(from).length - 1} times: write the plant anew`); writeFileSync(at, text.replace(from, () => to)); }
    let told = 0, seed = SEED, line = '';
    while (told < MOST && Date.now() - t0 < MINUTES * 60_000) {
      const left = MINUTES - (Date.now() - t0) / 60_000, out = chaos(dir, '--stories', String(MOST - told), '--minutes', left.toFixed(2), '--seed', String(seed), '--until-red', '--no-shrink', '--strict', ...val('--with', p.with ?? '').split(' ').filter(Boolean)), n = Number(/chaos: (\d+) stories/.exec(out)?.[1] ?? 0); told += n; if (!n) { line = `it does not run: ${out.slice(0, 300)}`; break; }
      const red = /RED seed (\d+) aim (\{.*?\}): (.*)/.exec(out); if (!red) continue; if (/^ok/m.test(chaos(PKG, '--strict', '--seed', red[1], '--aim', red[2]))) { line = `${red[3].slice(0, 170)} [seed ${red[1]} ${red[2]}]`; break; } seed = Number(red[1]) + 1; // (red without the plant too)
    }
    if (line) seen++; console.log(`${line ? 'SEEN  ' : 'UNSEEN'} ${p.id} (${p.rule}) after ${told} stories, ${((Date.now() - t0) / 1000).toFixed(0)} s: ${p.name}${line ? `\n        ${line}` : ''}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
console.log(`plants: ${seen} of ${list.length} seen`); process.exit(seen === list.length ? 0 : 1);
