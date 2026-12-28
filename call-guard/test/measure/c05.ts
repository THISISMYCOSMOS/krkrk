// Criterion 5: the table of every new feature, ten rounds a row, and the mutants of the code that judges.   node test/measure/c05.ts [run ...] [--part 1/3] [--smoke]
//   feature:wallet-window, feature:precheck   the real Lace (node test/measure/lace.ts up, then: empty): one process
//   feature:adopt                             Chromium with the browser killed (20), and the devnet (10)
//   feature:transfer, feature:steps           the devnet, a wallet per process: SEED_NO is the part's number
import { DEVNET_ENV, measure, type Counts, type Row, type RunDef, type Said, type Step } from './lib.ts';
import { mutantSteps } from './mutant-steps.ts';

const j = process.argv.indexOf('--part'), SEED_NO = j > 0 ? process.argv[j + 1].split('/')[0] : process.env.SEED_NO ?? '1', APP = process.env.APP ?? '/home/user/t3-work/apps/counter/dist', dev = { ...DEVNET_ENV, SEED_NO, APP }, web = { DAPP: 'http://localhost:3100' };
/** A step says how many rounds each row of the table got; over all steps: how many rows, and the fewest rounds a row has. */
const rowsOf = (rows: Row[]): Counts => { const n = new Map<string, number>(); for (const r of rows) for (const [k, v] of Object.entries(r.counts)) if (k.startsWith('row ')) n.set(k, (n.get(k) ?? 0) + v); return { rows: n.size, perRow: Math.min(...n.values()) }; };
const def = (run: string, scripts: string[], steps: (n: number) => Step[]): RunDef => ({ run: `feature:${run}`, scripts, zero: 'wrong', steps: (smoke) => steps(smoke ? 1 : 10), sum: rowsOf });
/** PASS and FAIL lines, a round each. */
const passFail = (key: (what: string) => string | null) => (out: string, exit: number): Said => { const c: Counts = { wrong: 0 }, bad: string[] = []; let n = 0; for (const m of out.matchAll(/^\s*[\d.]+s (PASS|FAIL) (.*)$/gm)) { const k = key(m[2]); if (m[1] === 'FAIL') { c.wrong++; bad.push(m[2].slice(0, 200)); } if (k) { n++; c[`row ${k}`] = (c[`row ${k}`] ?? 0) + 1; } } if (!n) throw new Error(`no round came to its end (exit ${exit})`); return { counts: c, ...(bad.length || exit ? { red: bad[0] ?? `exit ${exit}` } : {}) }; };
const half = (n: number) => (n === 1 ? [1] : [5, 5]);
const CELLS = ['window', 'made', 'written', 'handed', 'landed', 'silent', 'locked', 'elsewhere', 'other', 'gone'], CUTS = [1, 2, 3].flatMap((s) => ['before', 'after', 'landed'].map((a) => `${s}:${a}`));
/** start.cjs: N rounds of each row, and a NOT OK line for what was wrong. */
const lace = (id: string, words: string[], rows: string[], n: number, env: Record<string, string> = {}): Step => ({ id, cmd: ['node', 'test/lace/real/start.cjs', ...words, String(n)], env: { ...web, ...env }, minutes: 25, read: (out, exit) => { const bad = [...out.matchAll(/NOT OK (.*)$/gm)].map((m) => m[1]); if (!bad.length && exit) throw new Error(out.trim().split('\n').at(-1)?.slice(0, 200)); return { counts: { wrong: bad.length, ...Object.fromEntries(rows.map((r) => [`row ${r}`, n])) }, ...(bad.length ? { red: bad[0].slice(0, 300) } : {}) }; } });
const CODES = ['Rejected', 'PermissionRejected', 'Disconnected', 'InternalError', 'InvalidRequest'];
/** The wallet that has nothing cannot deploy: the one that has makes the contract first. */
const NODUST = 'A=$(node test/lace/real/onboard.cjs contract | sed -n "s/^ADDRESS //p") && [ -n "$A" ] && JOIN=$A CDP=http://127.0.0.1:9336 node test/lace/real/start.cjs nodust ';

await measure(5, 'test/measure/c05.ts', [
  def('wallet-window', ['test/lace/real/start.cjs', 'test/lace/real/page.ts', 'test/lace/real/lace.cjs'], (n) => [lace('overlap', ['overlap'], ['two tabs at once'], n), ...['balance', 'submit'].flatMap((s) => CODES.map((c) => lace(`${s} ${c}`, ['errors'], [`${s} ${c}`], n, { STEP: s, ONLY: c })))]),
  def('precheck', ['test/lace/real/start.cjs', 'test/lace/real/page.ts', 'test/lace/real/lace.cjs'], (n) => [lace('has DUST', ['check'], ['has DUST'], n), lace('no proof server', ['prover'], ['no proof server'], n), { ...lace('no DUST', [], ['no DUST'], n), cmd: ['bash', '-c', NODUST + String(n)] }]),
  def('adopt', ['test/adopt.browser.ts', 'test/devnet/move.ts'], (n) => [{ id: 'browser', cmd: ['node', 'test/adopt.browser.ts', '--rounds', String(2 * n), '--kills', String(n), '--log', '/dev/null'], minutes: 20, read: (out, exit) => { const m = /way adopt: (\d+)\/(\d+) right, (\d+) of them with the browser killed/.exec(out); if (!m) throw new Error(`no end (exit ${exit})`); const wrong = Number(m[2]) - Number(m[1]); return { counts: { wrong, 'row opened as it is': Number(m[2]) - n, 'row the browser is killed': n }, ...(wrong || exit ? { red: `${wrong} wrong, exit ${exit}` } : {}) }; } },
    ...half(n).map((k, i): Step => ({ id: `devnet ${i + 1}`, cmd: ['node', 'test/devnet/move.ts', 'run', '--rounds', String(k), '--scenes', 'adopt', '--log', '/dev/null'], env: dev, minutes: 40, read: passFail((w) => (/^adopt\d/.test(w) ? 'on the devnet, cut and maintained' : null)) }))]),
  def('transfer', ['test/devnet/transfer.ts', 'test/devnet/connector.ts'], (n) => CELLS.flatMap((c) => half(n).map((k, i): Step => ({ id: `${c} ${i + 1}`, cmd: ['node', 'test/devnet/transfer.ts', 'run', '--rounds', String(k), '--cells', c], env: dev, minutes: 30, read: passFail((w) => /^(\w+) \d+ \(/.exec(w)?.[1] ?? null) })))),
  def('steps', ['test/devnet/move.ts'], (n) => CUTS.flatMap((c) => half(n).map((k, i): Step => ({ id: `${c} ${i + 1}`, cmd: ['node', 'test/devnet/move.ts', 'run', '--rounds', String(k), '--scenes', 'steps', '--cuts', c, '--log', '/dev/null'], env: dev, minutes: 30, read: passFail((w) => /^steps\d+-(\d-\w+):/.exec(w)?.[1] ?? null) })))),
  { run: 'mutants', scripts: ['test/measure/mutant-steps.ts'], zero: 'survived', steps: (smoke) => mutantSteps(['move.mutants', 'more.mutants', 'inter.mutants'], 8, smoke) },
]);
