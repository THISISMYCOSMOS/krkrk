// Criterion 7: two apps that are not ours (test/measure/outside), 100 rounds each, and 20 more. Every round is on a devnet with real proofs: there is no fake chain here.
//   node test/measure/lace.ts devnet; SEED_NO=2 node test/measure/c07.ts app:bboard & SEED_NO=3 node test/measure/c07.ts app:battleship       then: devnet       [--smoke]
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DEVNET_ENV, PKG, WORK, measure, type Counts, type RunDef, type Step } from './lib.ts';
import { APPS, integration } from './outside/run.ts';
type Name = keyof typeof APPS;
const env = { ...DEVNET_ENV, SEED_NO: process.env.SEED_NO ?? '2' }, HEAD = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: PKG, encoding: 'utf8' }).stdout.trim();
const step = (app: Name, from: number, rounds: number): Step => ({ id: `${app} ${from}-${from + rounds - 1}`, cmd: ['node', 'test/measure/outside/run.ts', app, '--from', String(from), '--rounds', String(rounds), '--out', path.join(WORK, 'outside')], env, minutes: 90, read: (out, exit) => {
  const rows = [...out.matchAll(/^ROUND (\{.*\})$/gm)].map((m) => JSON.parse(m[1])); if (rows.length !== rounds) throw new Error(`${rows.length} of ${rounds} rounds (exit ${exit})`); const add = (k: string) => rows.reduce((a, r) => a + r[k], 0), of = (c: string) => rows.filter((r) => r.cut === c).length;
  const counts: Counts = { rounds, lost: add('lost'), twice: add('twice'), nextOk: add('nextOk'), silent: add('silent'), cutBefore: of('before'), cutHandedOver: of('handed over'), cutAfter: of('after the answer') }, bad = rows.filter((r) => r.lost || r.twice || !r.nextOk || r.silent); return { counts, ...(bad.length ? { red: JSON.stringify(bad[0]).slice(0, 500) } : {}) }; } });
const each = (n: number, of: number, f: (from: number, k: number) => Step) => Array.from({ length: Math.ceil(n / of) }, (_, i) => f(i * of + 1, Math.min(of, n - i * of))), scripts = ['test/measure/outside/run.ts', 'test/measure/outside/bboard.ts', 'test/measure/outside/battleship.ts'];
const app = (name: Name): RunDef => ({ run: `app:${name}`, scripts, zero: 'silent', steps: (smoke) => (smoke ? [step(name, 1, 2)] : each(100, 25, (f, k) => step(name, f, k))), with: () => ({ appCommit: APPS[name].commit, seed: HEAD, diff: `${APPS[name].diff} ${integration(name).slice(0, 12)}` }) });
await measure(7, 'test/measure/c07.ts', [app('bboard'), app('battleship'), { run: 'devnet', scripts, zero: 'silent', steps: (smoke) => (smoke ? [step('bboard', 101, 1)] : [step('bboard', 101, 10), step('battleship', 101, 10)]), with: () => ({ seed: HEAD }) }]);
