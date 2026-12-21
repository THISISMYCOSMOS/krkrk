// lab @tab for the six subjects (L7: scenes 1–9 by tab close too): a thin wrapper over the CLI, which now bundles every
// registered subject into the tab page (lab/runners/page.ts + lab/subjects/browser.ts, wasm loader of
// test/browser-devnet/build.ts). Same as
//   node lab/cli.ts lab --runner tab --subjects <six> --scenes <1–9 with their variants> [--runs N] [--out DIR] [--quiet]
//   PLAYWRIGHT_PATH=/opt/node-tools/node_modules/playwright/index.js node test/lab/subjects.tab.ts [--subjects a,b] [--runs N] [--out DIR] [--quiet]
import { main } from '../../lab/cli.ts';
import { SCENES } from '../../lab/engine/contract.ts';
import { SUBJECT_ORDER } from '../../lab/subjects/index.ts';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
process.exitCode = await main(['lab', '--runner', 'tab',
  '--subjects', arg('--subjects', SUBJECT_ORDER.join(',')),
  '--scenes', arg('--scenes', SCENES.filter((s) => s.point).map((s) => s.name).join(',')),
  '--runs', arg('--runs', '1'), '--out', arg('--out', 'lab-report-tab'),
  ...(process.argv.includes('--quiet') ? ['--quiet'] : [])]);
