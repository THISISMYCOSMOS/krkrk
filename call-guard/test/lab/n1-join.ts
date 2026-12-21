// N1 (FINDINGS 2026-12-22 §3, source rows H1–H4, H8 context): the silent fresh secret, reproduced in the lab before any fix.
//  1. pin: the installed @midnightntwrk/midnight-js-contracts 6.0.0 stores initialPrivateState as is in findDeployedContract
//     (setOrGetInitialPrivateState, dist/index.js ~5253) and throws PrivateStateNotFoundError without it (~5258): the two
//     lines the lab's fake findDeployedContract (lab/engine/fake-sdk.ts, E13) copies branch for branch.
//  2. the fake find does the same four things (overwrite / refuse when missing / store when missing / keep when stored).
//  3. opt-in scene 28 `join-fresh-secret` (#other-device, #store-wiped, #new-participant) for plain-sdk, official-best,
//     call-guard and vault-guard-portable, N runs each: a participant whose device holds nothing joins the official
//     examples' way (`existing ?? fresh` as initialPrivateState). Expected for every subject at df6f00f: the join returns
//     with no error, the device then holds a state that matches no landed count (a new secret: word `silent-fresh`),
//     the counts verdict is `lost`; #new-participant (nobody has called yet) is ok.
//  4. N1-2 (after the vault change): vault-guard-portable joins with vault.open / vault.create and find without
//     initialPrivateState: the join is refused (state-missing, nothing written), the lab as the person brings the
//     original device's backup (#other-device, #store-wiped) or chooses create (#new-participant), then ok; 0 red.
//   node test/lab/n1-join.ts [--runs N] [--log test/logs/n1-fix.txt]   (test/logs/n1-repro.txt: the same file at bd5d65d, before the fix)
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { main } from '../../lab/cli.ts';
import { fakeSdk } from '../../lab/engine/fake-sdk.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (k: string, d?: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const RUNS = Number(arg('--runs', '3'));
const out: string[] = []; const say = (s: string) => { out.push(s); console.log(s); };
say(`# N1 repro (lab scene 28 join-fresh-secret), ${new Date().toISOString()}, node ${process.version}, ${RUNS} run(s) per cell`);

// ---- 1. pin the library lines the fake copies
// the package exports no ./package.json: resolve its entry (dist/index.js) and read the package.json beside dist/
const entry = createRequire(path.join(here, '../../package.json')).resolve('@midnightntwrk/midnight-js-contracts');
const version = JSON.parse(readFileSync(path.join(path.dirname(entry), '..', 'package.json'), 'utf8')).version;
const dist = readFileSync(entry, 'utf8').split('\n');
assert.equal(path.basename(entry), 'index.js');
const start = dist.findIndex((l) => l.startsWith('const setOrGetInitialPrivateState = async (privateStates, options) => {'));
assert.ok(start > 0, 'setOrGetInitialPrivateState found in dist/index.js');
const body = dist.slice(start, start + 60);
const setAt = body.findIndex((l) => l.trim() === 'await privateStates.set(privateStateId, options.initialPrivateState);');
const guardAt = body.findIndex((l) => l.trim() === 'if (hasInitialPrivateState(options)) {');
const missAt = body.findIndex((l) => l.includes('throw new PrivateStateNotFoundError(`No private state found at private state ID'));
assert.ok(guardAt > 0 && setAt === guardAt + 1, 'initialPrivateState present -> set at once, no get before it');
assert.ok(missAt > setAt, 'initialPrivateState absent and nothing stored -> PrivateStateNotFoundError');
assert.ok(!body.slice(guardAt, setAt + 1).some((l) => /\.get\(/.test(l)), 'nothing read before the overwrite');
say(`ok pin: midnight-js-contracts ${version} dist/index.js setOrGetInitialPrivateState at line ${start + 1}: line ${start + setAt + 1} \`${body[setAt].trim()}\` right under \`${body[guardAt].trim()}\` (no read first); line ${start + missAt + 1} throws PrivateStateNotFoundError when it is absent and nothing is stored`);
assert.equal(version, '6.0.0');

// ---- 2. the lab's fake find does the same
{
  const store = new Map<string, unknown>();
  const ps = { get: async (k: string) => store.get(k) ?? null, set: async (k: string, v: unknown) => { store.set(k, v); }, remove: async (k: string) => { store.delete(k); }, clear: async () => store.clear() };
  const sdk = fakeSdk({ marker: 'm', era: 'v9' }); const p = { privateStateProvider: ps };
  const A = 'ab'.repeat(32);
  await assert.rejects(sdk.findDeployedContract!(p, { contractAddress: A, privateStateId: 'id' }), (e: any) => e.name === 'PrivateStateNotFoundError');
  await sdk.findDeployedContract!(p, { contractAddress: A, privateStateId: 'id', initialPrivateState: { v: 'first' } });
  assert.deepEqual(store.get('id'), { v: 'first' });
  const kept = await sdk.findDeployedContract!(p, { contractAddress: A, privateStateId: 'id' });
  assert.deepEqual(kept.deployTxData.private.initialPrivateState, { v: 'first' });
  await sdk.findDeployedContract!(p, { contractAddress: A, privateStateId: 'id', initialPrivateState: { v: 'fresh' } });
  assert.deepEqual(store.get('id'), { v: 'fresh' }, 'a stored state is overwritten with no error');
  await assert.rejects(sdk.findDeployedContract!(p, { contractAddress: A, initialPrivateState: 1 }), (e: any) => e.name === 'IncompleteFindContractPrivateStateConfig');
  say('ok fake find = 6.0.0: absent + nothing stored -> PrivateStateNotFoundError; present -> stored as is (also over a stored state, no error); absent + stored -> the stored state; initial without id -> IncompleteFindContractPrivateStateConfig');
}

// ---- 3. scene 28
const SUBJECTS = ['plain-sdk', 'official-best', 'call-guard', 'vault-guard-portable'];
const VARIANTS = ['other-device', 'store-wiped', 'new-participant'];
/** What each subject must show. The three that join the official examples' way: the repro. vault-guard-portable (N1-2:
 * vault open / create, join without initialPrivateState): the join is refused with nothing written, the person brings
 * the backup (or, as a new participant, chooses create), then ok: one intervention per cell. */
const OFFICIAL = { 'other-device': { result: 'lost', word: 'silent-fresh' }, 'store-wiped': { result: 'lost', word: 'silent-fresh' }, 'new-participant': { result: 'ok', word: 'joined-new' } };
const EXPECT: Record<string, Record<string, { result: string; word: string; actions?: string; device?: number }>> = {
  'plain-sdk': OFFICIAL, 'official-best': OFFICIAL, 'call-guard': OFFICIAL,
  'vault-guard-portable': {
    'other-device': { result: 'ok', word: 'state-missing', actions: 'import-backup', device: 3 },
    'store-wiped': { result: 'ok', word: 'state-missing', actions: 'import-backup', device: 3 },
    'new-participant': { result: 'ok', word: 'state-missing', actions: 'create-new', device: 1 },
  },
};
const tmp = mkdtempSync(path.join(tmpdir(), 'cg-n1-'));
try {
  const log = console.log; const lines: string[] = []; console.log = (...a: unknown[]) => { lines.push(a.join(' ')); };
  let code: number;
  try { code = await main(['lab', '--scenes', 'join-fresh-secret', '--subject-module', path.join(here, '../../lab/subjects/index.ts'), '--subjects', SUBJECTS.join(','), '--runs', String(RUNS), '--out', tmp, '--quiet']); }
  finally { console.log = log; }
  const rep = JSON.parse(readFileSync(path.join(tmp, 'report.json'), 'utf8'));
  assert.equal(rep.plaintext.hits, 0, 'no marker in any report file (L6)');
  assert.deepEqual(rep.scenes.at(-1).name, 'join-fresh-secret');
  assert.equal(rep.cells.length, SUBJECTS.length * VARIANTS.length * RUNS);
  say(`lab exit ${code}, ${rep.cells.length} cells, plaintext hits ${rep.plaintext.hits}`);
  say('subject / variant: result, first join word (n of runs), chain / device counts, interventions, person actions, red');
  for (const s of SUBJECTS) for (const v of VARIANTS) {
    const cs = rep.cells.filter((c: any) => c.subject === s && c.variant === v);
    const res = [...new Set(cs.map((c: any) => c.result))]; const w = cs.map((c: any) => c.outcomes[0]);
    const want = EXPECT[s][v];
    const line = `${s.padEnd(21)} #${v.padEnd(16)} ${res.join('|')} ${cs.filter((c: any) => c.result === want.result).length}/${cs.length}; ${[...new Set(w)].join('|')} ${w.filter((x: string) => x === want.word).length}/${cs.length}; chain ${[...new Set(cs.map((c: any) => c.counts.chain))].join('|')} device ${[...new Set(cs.map((c: any) => c.counts.device))].join('|')}; interventions ${cs.reduce((a: number, c: any) => a + c.interventions, 0)}; actions ${[...new Set(cs.flatMap((c: any) => c.human.actions))].join(' ') || '-'}; red ${cs.filter((c: any) => c.red).length}`;
    say(line);
    assert.ok(cs.every((c: any) => c.result === want.result), `${s} #${v}: ${want.result} in every run (${res})`);
    assert.ok(w.every((x: string) => x === want.word), `${s} #${v}: first join word ${want.word} in every run (${w})`);
    if (want.actions) {
      assert.ok(cs.every((c: any) => c.human.actions.join(' ') === want.actions && c.interventions === 1 && !c.red && c.counts.device === want.device && c.counts.chain === want.device), `${s} #${v}: person ${want.actions} once, then chain = device = ${want.device}, not red`);
      assert.ok(cs.every((c: any) => c.outcomes.at(-1) === 'joined'), `${s} #${v}: the join after the person goes through`);
    }
  }
  const silent = rep.cells.filter((c: any) => c.outcomes[0] === 'silent-fresh');
  const officialCells = rep.cells.filter((c: any) => c.subject !== 'vault-guard-portable' && c.variant !== 'new-participant');
  const vg = rep.cells.filter((c: any) => c.subject === 'vault-guard-portable');
  say(`RESULT fix (vault open / create + guard): vault-guard-portable ok ${vg.filter((c: any) => c.result === 'ok').length}/${vg.length}, silent fresh 0/${vg.length}, join refused with nothing written then the person's one action (${[...new Set(vg.flatMap((c: any) => c.human.actions))].join(' / ')}) in ${vg.filter((c: any) => c.interventions === 1).length}/${vg.length}, red ${vg.filter((c: any) => c.red).length}`);
  assert.equal(vg.filter((c: any) => c.outcomes[0] === 'silent-fresh').length, 0);
  assert.equal(code, 0, 'no red cell: lab exit 0');
  say(`RESULT repro: silent fresh secret (join returned with no error, device state after it matches no landed count while the chain holds the participant's calls) in ${silent.length}/${officialCells.length} cells of #other-device and #store-wiped for the three subjects that join the official examples' way (plain-sdk, official-best, call-guard); each such cell lost (chain 3, device 1)`);
  assert.equal(silent.length, officialCells.length);
} finally { rmSync(tmp, { recursive: true, force: true }); }
const lg = arg('--log');
if (lg) { mkdirSync(path.dirname(lg), { recursive: true }); writeFileSync(lg, out.join('\n') + '\n'); }
