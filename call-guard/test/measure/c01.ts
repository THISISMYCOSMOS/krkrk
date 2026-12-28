// Criterion 1: the backup is there first. Real Chromium, SIGKILL in every second run (test/backup-first.browser.ts). Alone on two processors or so: the moment of a kill is random, nothing is timed.
//   node test/measure/c01.ts [store|file|by-hand|no-screen] [--smoke]
import { createRequire } from 'node:module';
import { measure, num, pieces, type Counts, type RunDef, type Step } from './lib.ts';
const T = 'test/backup-first.browser.ts', { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js');
const browser = () => ({ browser: String(chromium.executablePath()).match(/chromium[^/]*/)?.[0] ?? '?' });
/** Four runs are one of each: call, deployment, and both killed. */
const place = (run: string, part: string): RunDef => ({ run, scripts: [T], zero: 'early', with: browser, steps: (smoke) => pieces(smoke ? 4 : 40, 4).map((n, i): Step => ({
  id: `${run}-${i + 1}`, cmd: ['node', T, '--runs', String(n), '--part', part, '--seed', String(i + 1)], minutes: 6, read: (out, exit) => {
    const m = new RegExp(`ok 1 ${part}: (\\d+) runs .*?(\\d+) ended with SIGKILL.*?before their envelope was there: (\\d+) .*?data back (\\d+) of \\d+, next request done (\\d+)`).exec(out);
    if (!m || exit) throw new Error(/AssertionError.*|Error: .*/.exec(out)?.[0] ?? 'no line of the runs'); return { counts: { requests: +m[1], firstCalls: n / 2, firstDeploys: n / 2, killed: +m[2], early: +m[3], restored: Math.min(+m[4], +m[5]) } as Counts };
  } })) });
await measure(1, 'test/measure/c01.ts', [place('store', 'store'), place('file', 'window'),
  { run: 'by-hand', scripts: [T], zero: 'early', with: browser, steps: (smoke) => [{ id: 'by-hand', cmd: ['node', T, '--runs', smoke ? '4' : '40', '--part', 'hand'], minutes: 5, read: (out, exit) => { if (exit) throw new Error('it did not end well'); return { counts: { requests: num(/a file by hand: (\d+) presses/, out), early: num(/before there was one: (\d+) handed over/, out) } }; } }] },
  { run: 'no-screen', scripts: [T], zero: 'startedAnyway', steps: () => [{ id: 'no-screen', cmd: ['node', T, '--part', 'none'], minutes: 3, read: (out) => ({ counts: { starts: 1, startedAnyway: /ok 1 no screen for the backup wired: the start says app-config/.test(out) ? 0 : 1 } }) }] }]);
