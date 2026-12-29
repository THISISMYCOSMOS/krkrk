// Can the property models see a defect at all? A model that takes a wrong store, or "nothing there", for what it expects is green over everything. So each of them is run
// twice with one seed and one number of runs: over the code as it is (green), and over a copy with one defect of the kind it is there for (red, by the model's own finding
// and not by a crash of the copy).   node test/models.unit.ts [part of a name]
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PKG = path.dirname(path.dirname(fileURLToPath(import.meta.url))), top = mkdtempSync(path.join(tmpdir(), 'cg-models-')); process.on('exit', () => rmSync(top, { recursive: true, force: true }));
type Patch = [file: string, from: string, to: string];
const UNTOLD: Patch = ['src/guard.ts', "const mark = d.outcome === 'stored' && !told && (after || holdUntold);", "const mark = d.outcome === 'stored' && !told && after;"];
interface Model { file: string; env: Record<string, string>; what: string; patches: Patch[]; finds: RegExp }
const MODELS: Model[] = [
  { file: 'invariants.prop.ts', env: { FC_RUNS: '300', FC_SEED: '7' }, what: 'a request that landed leaves no trace, and nobody was told of it', patches: [UNTOLD], finds: /I50 .* without anyone being told/ },
  { file: 'twice.prop.ts', env: { PART: 'calls', RUNS: '600', SEED: '7' }, what: 'the same request is made anew beside its own bytes that the wallet had taken and then refused', patches: [['src/guard.ts', 'const tookOnce = (e: JournalEntry) => wasTaken(e) && !outside(e);', 'const tookOnce = (e: JournalEntry) => false && wasTaken(e) && !outside(e);'], ['src/core/invariants.ts', "  invariant(!m, 'I174',", "  invariant(!m || true, 'I174',"]], finds: /seed \d+: / },
  { file: 'vault.prop.ts', env: { FC_RUNS: '60', FC_SEED: '7' }, what: 'a write of the app does not count as a step of its history', patches: [['vault/vault.ts', '=> (m ? bump(m, h, false, by) : fresh(h));', '=> (m ? { ...bump(m, h, false, by), generation: m.generation } : fresh(h));']], finds: /V-I2|generation/ },
  { file: 'deploy.prop.ts', env: { FC_RUNS: '60', FC_SEED: '7' }, what: 'the first private state of a deployment is not stored, and it is said to be done', patches: [['start/deploy.ts', "      if ('state' in next) await first(", "      if (false as boolean) await first("]], finds: /AssertionError.*the end, device/ },
  { file: 'start.backup.prop.ts', env: { FC_RUNS: '80', FC_SEED: '7' }, what: 'an older file is said to be the same as what is here', patches: [["start/backup.ts", "(r) => r.verdict === 'older') ? 'backup-older' : 'backup-same';", "(r) => r.verdict === 'older') ? 'backup-same' : 'backup-same';"]], finds: /"(older|same)"/ },
  { file: 'backup-two.prop.ts', env: { FC_RUNS: '60', FC_SEED: '7' }, what: 'a request goes before the envelope that has it is written', patches: [
    // (written, and not waited for: neither before the wallet's bytes go nor right at the hand-over, and nothing says so)
    ['start/backup.ts', 'if (entry && !at.came) { going.set(entry.id, entry); unheld.add(entry.id); }\n', 'if (entry && !at.came) { going.set(entry.id, entry); unheld.add(entry.id); } if (!fresh) { void writeAuto(); return; }\n'],
    ['start/backup.ts', 'if ((!folder && !stock) || cutNow) return;', 'if ((!folder && !stock) || cutNow || d.first) return;']], finds: /\b[cg]: it went (without|before) its envelope/ },
];
/** This package in a folder of its own; what is heavy and not needed (logs, builds) stays out. */
function copy(name: string, patches: Patch[]): string {
  const to = path.join(top, name); mkdirSync(to); for (const d of ['src', 'start', 'vault', 'portable', 'test', 'package.json', 'docs/START.md']) cpSync(path.join(PKG, d), path.join(to, d), { recursive: true, filter: (f) => !/\/test\/(logs|lace|lab|devnet|pack)(\/|$)/.test(f) });
  symlinkSync(realpathSync(path.join(PKG, 'node_modules')), path.join(to, 'node_modules'));
  for (const [f, from, by] of patches) { const at = path.join(to, f), s = readFileSync(at, 'utf8'); assert.equal(s.split(from).length, 2, `${name}: the place of the defect is not in ${f} exactly once: ${from}`); writeFileSync(at, s.replace(from, () => by)); }
  return to;
}
/** Seconds of processor time a process has had (`ps`: [[dd-]hh:]mm:ss, on a Mac with hundredths). */
const spent = (pid: number): number => { const [t, d = 0] = spawnSync('ps', ['-o', 'time=', '-p', String(pid)], { encoding: 'utf8' }).stdout.trim().split('-').reverse(); return Number(d) * 86_400 + t.split(':').reduce((s, x) => s * 60 + Number(x), 0); };
/** A model that hangs is ended: one that worked for four minutes, or did not work at all for two. How long that is on the wall is the machine's business: a busy one gives it little of itself. */
const run = (dir: string, m: Model) => new Promise<{ code: number | null; out: string }>((ok) => {
  let out = '', had = 0, idle = 0; const c = spawn(process.execPath, [`test/${m.file}`], { cwd: dir, env: { ...process.env, ...m.env }, stdio: ['ignore', 'pipe', 'pipe'] });
  const look = setInterval(() => { const now = spent(c.pid!); idle = now > had ? 0 : idle + 5; had = Math.max(had, now); if (had > 240 || idle > 120) { out += `\nended: ${had} s of work, the last ${idle} s without any`; c.kill('SIGKILL'); } }, 5_000);
  for (const s of [c.stdout, c.stderr]) s.on('data', (x) => { out += x; }); c.on('exit', (code) => { clearInterval(look); ok({ code, out }); });
});

if (process.argv.includes('--check-sites')) { // (test/sites.check.ts: only whether the places of the defects are there)
  let bad = 0; for (const m of MODELS) for (const [f, from] of m.patches) { const n = readFileSync(path.join(PKG, f), 'utf8').split(from).length - 1; if (n !== 1) bad++; console.log(`${m.file}: ${n === 1 ? 'ok' : `ERROR found ${n} times in ${f}: ${from.slice(0, 120)}`}`); }
  process.exit(bad ? 1 : 0);
}
const only = process.argv[2];
for (const m of MODELS.filter((x) => !only || x.file.includes(only))) {
  const bad = copy(m.file, m.patches), [good, red] = await Promise.all([run(PKG, m), run(bad, m)]);
  assert.equal(good.code, 0, `${m.file} is red over the code as it is:\n${good.out.slice(-1500)}`);
  assert.equal(red.code, 1, `${m.file} does not see it: ${m.what}`); assert.doesNotMatch(red.out, /SyntaxError|ERR_MODULE_NOT_FOUND/); const why = red.out.split('\n').find((l) => /Error|violat|FAIL/i.test(l) && !/^\s*throw |^\s*at /.test(l) && m.finds.test(l)); assert.ok(why, `${m.file} is red for another reason:\n${red.out.slice(0, 2500)}`);
  rmSync(bad, { recursive: true, force: true }); console.log(`ok the model sees it: ${m.file}: ${m.what} (${why.trim().slice(0, 150)})`);
}
