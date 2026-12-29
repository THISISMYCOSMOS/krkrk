// Criterion 7's counting (test/measure/evidence.ts): what the plan asks for, what is counted of the judged lines, and the seal. Run: node test/evidence.unit.ts
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { APPS, count, CUTS, planned, sealed, type Judged } from './measure/evidence.ts';
import { unmet } from './done.ts';
let n = 0; const ok = (s: string) => { console.log(`ok ${s}`); n++; }, as = (id: string, label = 'ok'): Judged => ({ id, label, lost: label === 'lost', double: label === 'double', stuck: label === 'stuck' });
const G = planned('guarded'), P = planned('plain'), by = (l: string[], i: number) => { const m = new Map<string, number>(); for (const x of l) m.set(x.split('/')[i], (m.get(x.split('/')[i]) ?? 0) + 1); return [...m.values()]; };
assert.equal(G.length, 240); assert.equal(P.length, 60); assert.equal(new Set([...G, ...P]).size, 300); assert.deepEqual(by(P, 0), APPS.map(() => 15)); assert.deepEqual(by(P, 2), CUTS.map(() => 10)); ok('240 and 60 runs: of the plain arm 15 of each app and 10 of each cut');
const all = [...G, ...P].map((x) => as(x)), change = (f: (j: Judged, i: number) => Judged) => all.map(f);
{ const r = count('guarded', all); assert.deepEqual(r.off, []); assert.deepEqual(unmet(['runs=240', 'apps=4', 'cuts=6', 'perCell=10', 'lost=0', 'double=0', 'stuck=0', 'wrong=0', 'incomplete=0'], r.counts), []); assert.equal(r.table.length, 5); ok('all of it as planned'); }
{ const r = count('guarded', change((j, i) => (i === 0 ? { ...as(j.id, 'lost'), double: true } : i === 1 ? as(j.id, 'double') : i === 2 ? as(j.id, 'stuck') : j))).counts; assert.deepEqual([r.wrong, r.lost, r.double, r.stuck], [2, 1, 2, 1]); ok('a run that is lost and double is one wrong run, and counts in both; a stuck one is no wrong one'); }
{ const f = (k: number) => count('guarded', change((j, i) => (i < k ? as(j.id, i % 2 ? 'incomplete' : 'unverified') : j))).counts; assert.deepEqual(unmet(['incompletePct<=5'], f(12)), []); assert.equal(unmet(['incompletePct<=5'], f(13)).length, 1); ok('12 of 240 that did not end are allowed, 13 are not'); }
{ const f = (k: number) => count('plain', change((j, i) => (i >= 240 && i < 240 + k ? as(j.id, 'lost') : j))); assert.deepEqual(unmet(['wrongPct>=30'], f(18).counts), []); assert.equal(unmet(['wrongPct>=30'], f(17).counts).length, 1); assert.deepEqual(f(18).table, []); assert(!APPS.some((a) => JSON.stringify(f(18)).includes(a))); ok('the plain arm: 18 of 60 wrong are enough, 17 are not; no app is named'); }
assert.match(count('guarded', all.slice(1)).off.join(), /1 runs of the plan are missing/); assert.match(count('guarded', [...all, all[0]]).off.join(), /there twice/); assert.match(count('guarded', [...all, as('sotto/CG/reload/10')]).off.join(), /not in the plan/); assert.match(count('guarded', change((j, i) => (i ? j : { ...j, lost: true }))).off.join(), /label/); ok('missing, repeated, unplanned runs and a label that is not so are said');
{
  const dir = mkdtempSync(path.join(tmpdir(), 'cg-evidence-')); process.on('exit', () => rmSync(dir, { recursive: true, force: true })); const sha = (s: string) => createHash('sha256').update(s).digest('hex'), files = ['plan.json', 'judge.mjs', 'x.tgz', ...APPS.map((a) => `cg-${a}.diff`)], seal = (l = files) => { const s = l.map((f) => `${sha(f)}  ${f}\n`).join(''); writeFileSync(path.join(dir, 'SEAL.sha256'), s); return sha(s); };
  for (const f of files) writeFileSync(path.join(dir, f), f); writeFileSync(path.join(dir, 'runs.jsonl'), 'raw'); const s = sealed(dir, `sealed: ${seal()}`); assert.deepEqual(s.off, []); assert.deepEqual([s.with.raw, s.with.tgz, s.with.diff.split(' ').length], [sha('raw'), sha('x.tgz'), 4]);
  assert.match(sealed(dir, 'a draft').off.join(), /does not name this seal/); writeFileSync(path.join(dir, 'cg-sotto.diff'), 'later'); assert.match(sealed(dir, seal()).off.join(), /cg-sotto\.diff was changed after the seal/); const less = seal(files.filter((f) => !/sotto|tgz|judge/.test(f))); assert.match(sealed(dir, less).off.join(), /no cg-sotto\.diff.*no package.*no judge/); ok('the seal: named by the plan, nothing changed after it, nothing left out');
}
console.log(`${n} ok`);
