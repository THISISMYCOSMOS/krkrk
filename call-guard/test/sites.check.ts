// Every defect that a test must be able to see (test/mutants.ts, test/*.mutants.ts, test/models.unit.ts) is a patch of a place in the sources, found by its text. Code that moves on leaves such a
// place behind, and the defect is then tried by nobody: said here, at each `npm test`, and not weeks later in a run of all mutants. Only the places are looked up; no mutant runs (8 s).
//   node test/sites.check.ts [part of a file name]
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname, only = process.argv[2] ?? '', files = [...readdirSync(here).filter((f) => /^(.+\.)?mutants\.ts$/.test(f)), 'models.unit.ts'].sort().filter((f) => f.includes(only));
let bad = files.length ? 0 : 1, sites = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, [path.join(here, f), '--check-sites'], { cwd: path.dirname(here), encoding: 'utf8', timeout: 120_000 }), lines = r.stdout.split('\n'), found = lines.filter((l) => /^\S+: ok$/.test(l)).length, lost = lines.filter((l) => /\bERROR\b/.test(l)); sites += found;
  if (r.status === 0 && found && !lost.length) continue;
  bad++; console.log(`RED ${f}: ${lost.length ? 'a place of a defect is not in the sources as it is written there' : `it did not say that its places are there (exit ${r.status})`}\n  ${(lost.length ? lost : [r.stderr.slice(-600)]).join('\n  ').slice(0, 3000)}`);
}
console.log(bad ? `${bad} red` : `ok the places of all ${sites} defects are in the sources (${files.length} files)`); process.exit(bad ? 1 : 0);
