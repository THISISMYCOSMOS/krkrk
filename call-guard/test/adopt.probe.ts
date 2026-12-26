// The drop condition of `adopt` (docs/product/NEXT-FEATURES.md 3), measured before it was built and kept: does joinAsNew(spec, <the
// old store's value>) alone move a person's data over, with no dangerous cell? The old store is the official Level provider under
// its own name (memory-level here; real Chromium: test/adopt.browser.ts), written by the app before call-guard, the deployer's own
// signing key beside the state. Three ways, on the same cells (test/adopt.cells.ts):
//   new      join(); on 'state-missing', joinAsNew(spec, old state)            (what a developer would write)
//   new+key  the same, with cg.vault.setSigningKey(old key) before joinAsNew
//   adopt    join(spec, { adopt })
//   node test/adopt.probe.ts [--log test/logs/adopt-probe.txt]
import { writeFileSync } from 'node:fs';
import { CELLS, type Way } from './adopt.cells.ts';

const args = process.argv.slice(2), at = args.indexOf('--log'), ways = (args.includes('--ways') ? args[args.indexOf('--ways') + 1].split(',') : ['new', 'new+key', 'adopt']) as Way[];
const out: string[] = [], say = (s: string) => { out.push(s); console.log(s); };
const wrong: Record<string, number> = Object.fromEntries(ways.map((w) => [w, 0]));
for (const [name, cell] of Object.entries(CELLS)) {
  say(name);
  for (const w of ways) { const [ok, what] = await cell(w).catch((e): [boolean, string] => [false, `threw ${String(e).slice(0, 160)}`]); if (!ok) wrong[w]++; say(`  ${w.padEnd(8)} ${ok ? 'ok   ' : 'WRONG'} ${what}`); }
}
say(`wrong cells of ${Object.keys(CELLS).length}: ${ways.map((w) => `${w} ${wrong[w]}`).join(', ')}`);
if (at >= 0) writeFileSync(args[at + 1], `${out.join('\n')}\n`);
if (ways.includes('adopt') && wrong.adopt) process.exitCode = 1;
