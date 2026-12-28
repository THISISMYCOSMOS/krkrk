// Criterion 11: the whole of it, once, after the freeze.   node test/measure/c11.ts npm-test|mutants|long-properties|t3 [--part 1/3] [--smoke]
//   npm-test         every command of package.json's `test`, each a step of its own (so that three processes can share them): all of them have to end with 0
//   mutants          every mutant suite (test/measure/mutant-steps.ts); those of the situation table are criterion 13's
//   long-properties  the property tests with FC_RUNS far over their own number, and seeds drawn from the commit
//   t3               the lab layer of this package, (라-새) ten times, and the lines over that and criterion 4's devnet runs: so c04 has to be there first
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PKG, measure, type Step } from './lib.ts';
import { SUITES, mutantSteps } from './mutant-steps.ts';
import { CELLS, home, labSteps } from './t3-steps.ts';

const smoke = process.argv.includes('--smoke'), git = (...a: string[]) => spawnSync('git', a, { cwd: PKG, encoding: 'utf8' }).stdout.trim(), HEAD = git('rev-parse', 'HEAD');
/** A seed nobody knew before the freeze: out of the commit's name. */
const seed = (what: string) => String(parseInt(createHash('sha256').update(`${HEAD} ${what}`).digest('hex').slice(0, 7), 16));
const passes = (out: string, exit: number) => ({ counts: { ok: exit === 0 ? 1 : 0, failed: exit === 0 ? 0 : 1 }, ...(exit ? { red: `exit ${exit}: ${out.trim().split('\n').slice(-3).join(' / ').slice(0, 300)}` } : {}) });

const TESTS = (JSON.parse(readFileSync(path.join(PKG, 'package.json'), 'utf8')).scripts.test as string).split('&&').map((s) => s.trim());
const npm = (): Step[] => (smoke ? TESTS.filter((t) => /done\.unit|hash\.unit|tsc -p vault|SLOW=20 node test\/situations\.more/.test(t)) : TESTS).map((t) => { const words = t.split(/\s+/), env: Record<string, string> = {}; while (/^\w+=/.test(words[0])) { const [k, v] = words.shift()!.split('='); env[k] = v; }
  return { id: t, cmd: words[0] === 'tsc' ? ['node_modules/.bin/tsc', ...words.slice(1)] : words, env, minutes: 25, read: passes }; });

/** [file, words after it, runs]: about ten minutes each on a free core. */
const LONG: [string, string[], number][] = [['test/invariants.prop.ts', [], 30_000], ['test/vault.prop.ts', [], 5_000], ['test/deploy.prop.ts', [], 5_000], ['test/twice.prop.ts', [], 5_000], ['test/start.backup.prop.ts', [], 2_000], ['test/backup-two.prop.ts', [], 1_000], ['test/folder.prop.ts', [], 1_000]];
const long = (): Step[] => LONG.map(([f, words, full]) => [f, words, smoke ? (f.includes('start.backup') ? 120 : 20) : full] as const).map(([f, words, runs]) => ({ id: f, cmd: ['node', f, ...words], env: { FC_RUNS: String(runs), FC_SEED: seed(f), RUNS: String(runs), SEED: seed(f) } /* (test/twice.prop.ts reads the short names) */, minutes: 90, read: (out, exit) => ({ counts: { stories: exit === 0 ? runs : 0, failed: exit === 0 ? 0 : 1 }, ...(exit ? { red: `FC_SEED=${seed(f)} exit ${exit}: ${out.trim().split('\n').slice(-6).join(' / ').slice(0, 500)}` } : {}) }) }));

const t3 = async (): Promise<Step[]> => {
  const { dir, dist } = await home(smoke), lab = await labSteps(smoke), need = smoke ? 2 : CELLS.length, have = (d: string) => (existsSync(path.join(dir, d)) ? readdirSync(path.join(dir, d)) : []);
  return [{ id: 'ra-new', cmd: ['node', 'test/measure/t3-ranew.ts', '--rounds', smoke ? '2' : '10'], env: { CG_020_DIST: dist }, minutes: 20, read: (out) => { const m = /^= (\{.*\})$/m.exec(out)!; return { counts: JSON.parse(m[1]) }; } }, ...lab,
    { id: 'lines', cmd: ['node', 'test/measure/t3-lines.ts', dir], minutes: 5, early: () => { const cells = have('devnet').filter((c) => existsSync(path.join(dir, 'devnet', c, 'verdicts.jsonl'))).length, parts = have('.').filter((d) => existsSync(path.join(dir, d, 'verdicts.jsonl'))).length, want = lab.length; return cells < need ? `${cells} of ${need} devnet cells (criterion 4) are there` : parts < want ? `${parts} of ${want} lab parts are there` : undefined; },
      read: (out) => { const m = /^= (\{.*\})$/m.exec(out); if (!m) throw new Error('no lines'); const { ga, na, da, ma, raOther, raOriginal } = JSON.parse(m[1]); return { counts: { ga, na, da, ma, raOther, raOriginal } }; } }];
};
await measure(11, 'test/measure/c11.ts', [
  { run: 'npm-test', scripts: [], zero: 'failed', steps: npm },
  { run: 'mutants', scripts: ['test/measure/mutant-steps.ts'], zero: 'survived', steps: () => mutantSteps(smoke ? ['once.mutants', 'copies.mutants'] : SUITES, 8, smoke) },
  { run: 'long-properties', scripts: LONG.map(([f]) => f), zero: 'failed', steps: long, with: () => ({ seeds: LONG.map(([f]) => `${path.basename(f)} ${seed(f)}`).join(', ') }) },
  { run: 't3', scripts: ['test/measure/t3-ranew.ts', 'test/measure/t3-lines.ts', 'test/measure/t3-steps.ts'], zero: 'raNotOk', steps: t3, with: async () => ({ planCommit: git('log', '-1', '--format=%H', '--', 'test/logs/gate3-T3-R4/devnet-plan.jsonl'), tgz: (await home(smoke)).sha }) },
]);
