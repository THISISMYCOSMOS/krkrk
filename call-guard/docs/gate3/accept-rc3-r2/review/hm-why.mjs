// same patches as hand-mutants.mjs (H1,H8,H5b,H6,H9); runs calltx.unit.ts only and prints the assertion that failed, plus the unmutated baseline
import { readFileSync, writeFileSync } from 'node:fs'; import { spawnSync } from 'node:child_process';
const src0 = readFileSync('/home/user/acc2/after/regress/hand-mutants.mjs', 'utf8'); const G = 'src/guard.ts', D = 'src/core/decide.ts';
const M = Function('G', 'D', src0.slice(src0.indexOf('const M = ') , src0.indexOf('for (const id of ids')) + '; return M;')(G, D);
const run = () => { const r = spawnSync('node', ['test/calltx.unit.ts'], { encoding: 'utf8', maxBuffer: 1 << 28 }); return { code: r.status, why: r.stderr.split('\n').filter((l) => /AssertionError|calltx.unit.ts:\d+|^\s+at .*test\//.test(l)).slice(0, 3).join(' | ').slice(0, 420), last: r.stdout.trim().split('\n').at(-1).slice(0, 120) }; };
console.log('baseline', JSON.stringify(run()));
for (const id of ['H1', 'H8', 'H5b', 'H6', 'H9']) { const [name, f, from, to, f2, t2] = M[id]; const s = readFileSync(f, 'utf8'); writeFileSync(f, f2 ? s.replace(from, () => to).replace(f2, () => t2) : s.replace(from, () => to)); console.log(id, name.slice(0, 60), JSON.stringify(run())); writeFileSync(f, s); }
