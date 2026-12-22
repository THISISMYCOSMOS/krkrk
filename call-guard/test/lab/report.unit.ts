// lab report: JSON matches lab/report/schema.json, the HTML page is one self-contained file, no secret in any report
// file (L6), a planted secret IS found, and the exit code is not 0 when a cell is wrong (L2).
//   node test/lab/report.unit.ts [--log test/logs/lab-report.txt]
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { main, repoOnly } from '../../lab/cli.ts';
import { validate } from '../../lab/report/validate.ts';
import { scanText, secretsOf } from '../../lab/report/plaintext.ts';
import { stateHash } from '../../src/index.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const schema = JSON.parse(readFileSync(path.join(here, '../../lab/report/schema.json'), 'utf8'));
const out: string[] = []; const say = (s: string) => { out.push(s); console.log(s); };
const tmp = mkdtempSync(path.join(tmpdir(), 'cg-lab-rep-'));
const quiet = async (argv: string[]) => { const log = console.log; const lines: string[] = []; console.log = (...a: unknown[]) => { lines.push(a.join(' ')); }; try { return { code: await main(argv), lines }; } finally { console.log = log; } };
try {
  // 1. a full fake-chain grid of the two reference subjects
  const d1 = path.join(tmp, 'full');
  const r1 = await quiet(['lab', '--out', d1, '--quiet']);
  const rep = JSON.parse(readFileSync(path.join(d1, 'report.json'), 'utf8'));
  const errs = validate(schema, rep);
  assert.deepEqual(errs, [], `schema: ${errs.slice(0, 5).join('; ')}`);
  // 2 subjects × (baseline + 1–9 @block + 8 chain variants of scene 4 + 10–18 with variants + LAB3 19–26 @block: 19 ×2,
  // 20, 23, 24 ×2, 25 ×2, 26 = 9; 21 runs @kill / @tab only, 22 is an alias, 27 is skipped)
  const CELLS = 2 * (1 + 9 + 8 + 11 + 9);
  assert.equal(rep.cells.length, CELLS); assert.equal(rep.scenes.length, 25); assert.equal(rep.schema, 'call-guard-lab-report/2');
  assert.deepEqual(rep.aliases.map((a: any) => a.n), [22, 23]); assert.deepEqual(rep.skipped.map((a: any) => a.n), [27]);
  assert.equal(r1.code, 0, r1.lines.join('\n')); assert.equal(rep.summary.exitCode, 0); assert.equal(rep.plaintext.hits, 0);
  const jsonl = readFileSync(path.join(d1, 'runs.jsonl'), 'utf8').trim().split('\n');
  assert.equal(jsonl.length, CELLS); for (const l of jsonl) assert.deepEqual(validate(schema.$defs.cell, JSON.parse(l), schema), []);
  say(`ok report.json valid against schema.json (${rep.cells.length} cells, ${rep.scenes.length} scenes, aliases 22 23, 27 skipped); runs.jsonl ${jsonl.length} lines, each a valid cell; exit 0`);
  const html = readFileSync(path.join(d1, 'report.html'), 'utf8');
  assert.match(html, /^<!doctype html>/); assert.doesNotMatch(html, /<script|<link|src=|href=/i);
  for (const c of rep.cells) assert.ok(html.includes(c.id.split('/')[0]));
  say(`ok report.html: one page, no script / link / external resource (${html.length} bytes)`);
  // the comparison is reported as is: plain-sdk loses where it has no journal, call-guard nowhere inside its caps
  assert.ok(rep.summary.subjects['plain-sdk'].losesIn.includes('cut-after-submit@block'));
  const OUTSIDE = ['device-store-wiped', 'move-pending-export', 'cut-after-submit@block#indexer-stale-past-margin', 'store-changed-outside@block#other', 'journal-unreadable@block'];
  assert.deepEqual(rep.summary.subjects['call-guard'].losesIn.filter((w: string) => !OUTSIDE.includes(w)), []);
  assert.ok(rep.cells.filter((c: any) => OUTSIDE.includes(c.id.slice(c.subject.length + 1)) && c.subject === 'call-guard').every((c: any) => !c.inCaps && !c.red));
  assert.ok(rep.cells.filter((c: any) => c.variant === 'indexer-stale-past-margin').every((c: any) => !c.inCaps && !c.red), 'beyond-the-assumption variant: outside caps, never red');
  assert.ok(html.includes('cut-after-submit#fail-fallible'), 'the html has a row per chain variant');
  say(`ok loses in (scene 4 chain variants included; #indexer-stale-past-margin, 25#other, 26 outside caps) — plain-sdk: ${rep.summary.subjects['plain-sdk'].losesIn.join(' ')}; call-guard (outside caps only): ${rep.summary.subjects['call-guard'].losesIn.join(' ')}`);
  // LAB3: the next call is made in every scene; call-guard's person entries block it (stuck), its own person path
  // (resolve / discard) clears them in one round: counted as interventions, not red
  const cg = rep.summary.subjects['call-guard'];
  assert.deepEqual(cg.stuckIn, ['cut-after-submit@block#fail-fallible', 'network-restart', 'ledger-era-mismatch#unlanded', 'fail-fallible@block']);
  for (const c of rep.cells.filter((x: any) => x.result === 'stuck')) assert.ok(c.subject === 'call-guard' && c.human.after === 'ok' && !c.red && c.interventions >= 1, c.id);
  assert.equal(rep.summary.interventions, rep.cells.reduce((a: number, c: any) => a + c.interventions, 0));
  assert.equal(rep.summary.subjects['plain-sdk'].interventions, 0); assert.ok(cg.interventions > 0 && cg.personActions > 0);
  assert.ok(html.includes('interventions'), 'the html shows interventions');
  say(`ok interventions: call-guard ${cg.interventions} in ${cg.interventionRuns} cells (person actions ${cg.personActions}; stuck ${cg.stuckIn.length}, each cleared by its person path: ${cg.stuckIn.join(' ')}), plain-sdk 0; summary.interventions = sum of cells`);

  // 2. L6: no secret form in any report file. The marker IS in the device private states (checked: stateOf has it),
  // so 0 hits means the report kept it out, not that there was nothing to leak.
  const secrets = secretsOf('LAB-MARKER-abc', stateHash);
  assert.deepEqual(scanText('x LAB-MARKER-abc y', secrets), ['marker']);
  assert.deepEqual(scanText(Buffer.from('LAB-MARKER-abc').toString('hex'), secrets), ['marker-hex']);
  assert.ok(scanText(`h=${stateHash({ count: 3n, secret: 'LAB-MARKER-abc', sk: new TextEncoder().encode('sk:LAB-MARKER-abc') })}`, secrets).includes('state-hash(count 3)'));
  say('ok plaintext scanner finds the marker as text, as hex and a state hash of a reachable count');
  {
    // the marker really is in what the devices keep (lab storage is plain files): there was something to leak
    const { InProcessHost } = await import('../../lab/runners/fake.ts');
    const { builtinSubjects } = await import('../../lab/engine/reference/node.ts');
    const { FakeChain } = await import('../../lab/engine/fake-chain.ts');
    const root = path.join(tmp, 'dev');
    const lab = { chain: new FakeChain(), marker: 'LAB-MARKER-ondisk', scope: 'a', timing: { waitMs: 1500, pollMs: 2, ttlMarginMs: 120000 }, contract: { address: '02ab', privateStateId: 'lab-ps', circuitId: 'increment' }, root };
    const h = new InProcessHost(builtinSubjects()['call-guard'], lab); const st = h.newStorage('x'); const d = await h.open({ storage: st });
    assert.equal((await d.call()).ok, true);
    const { readdirSync } = await import('node:fs'); const kvDir = path.join(st, 'kv', 'private-state');
    assert.ok(readdirSync(kvDir).some((f) => readFileSync(path.join(kvDir, f), 'utf8').includes('LAB-MARKER-ondisk')));
    say('ok the marker is in the device private state on disk (so 0 hits in the report means it was kept out)');
  }
  const d2 = path.join(tmp, 'leaky');
  const r2 = await quiet(['lab', '--out', d2, '--quiet', '--subject-module', path.join(here, 'fixtures/subjects.ts'), '--subjects', 'leaky', '--scenes', 'baseline']);
  const rep2 = JSON.parse(readFileSync(path.join(d2, 'report.json'), 'utf8'));
  assert.equal(r2.code, 3); assert.ok(rep2.plaintext.hits > 0);
  say(`ok a subject that writes the marker into its error text: plaintext hits ${rep2.plaintext.hits}, exit 3`);

  // 3. L2: a wrong cell makes the exit code non-zero
  const d3 = path.join(tmp, 'broken');
  const r3 = await quiet(['lab', '--out', d3, '--quiet', '--subject-module', path.join(here, 'fixtures/subjects.ts'), '--subjects', 'call-guard~broken']);
  const rep3 = JSON.parse(readFileSync(path.join(d3, 'report.json'), 'utf8'));
  assert.equal(r3.code, 1); assert.ok(rep3.summary.red > 0);
  say(`ok an asserted subject that loses (call-guard~broken = plain SDK): red ${rep3.summary.red} (${rep3.summary.redCells.slice(0, 4).join(', ')}, …), exit 1`);
  // usage errors
  assert.equal((await quiet(['lab', '--runner', 'nope'])).code, 4); assert.equal((await quiet(['lab', '--scenes', 'nope'])).code, 4); assert.equal((await quiet(['lab', '--scenes', 'cut-after-submit#nope'])).code, 4);
  say('ok usage errors: exit 4');
  // REPORT §4: what an installed package cannot run says so (test/pack/smoke.mjs checks it on the tarball)
  for (const o of [{ runner: 'tab' }, { runner: 'all' }, { runner: 'fake', bench: true }, { runner: 'fake', mutants: true as const }]) { assert.match(repoOnly(o, true) ?? '', /only from a checkout/); assert.equal(repoOnly(o, false), undefined); }
  for (const runner of ['fake', 'kill']) assert.equal(repoOnly({ runner }, true), undefined);
  say('ok tab, all, --bench, --mutants: repository only, said in one line; fake and kill run installed');
} finally { rmSync(tmp, { recursive: true, force: true }); }
const i = process.argv.indexOf('--log');
if (i > 0) { mkdirSync(path.dirname(process.argv[i + 1]), { recursive: true }); writeFileSync(process.argv[i + 1], `# node test/lab/report.unit.ts (${new Date().toISOString()}, node ${process.version})\n${out.join('\n')}\n`); }
// LAB4: the bench grid + checker test runs from here so `npm run test:lab` covers it without a package.json change
// (its own process, so this file's --log is not passed on)
{ const { execFileSync } = await import('node:child_process'); execFileSync(process.execPath, [path.join(here, 'bench.unit.ts')], { stdio: 'inherit' }); }
