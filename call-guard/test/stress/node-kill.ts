// The smaller sibling of chaos.ts --node, with what only real processes have: several of them over one folder (LevelDB, link(), the open database that says who lives: start/filelocks.ts),
// killed with SIGKILL at a random moment or before a random fs call, started again, until a queue of jobs is done. Each job is given to several of them at once, as a queue delivers it twice.
// Then: every job took effect once, the private state is what the chain has, and nobody was left without a way on.
//   node test/stress/node-kill.ts [--stories 10] [--minutes 4] [--seed 1]
import '../fast-kdf.ts';
import { fork } from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CODE, SPEC, dirWorld, openNode } from '../node.fixture.ts';

/** As in make.ts (which brings the virtual clock with it). */
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const HERE = fileURLToPath(import.meta.url), sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), args = process.argv.slice(2), num = (n: string, d: number) => { const i = args.indexOf(n); return i < 0 ? d : Number(args[i + 1]); };
interface Job { at: string; dir: string; jobs: string[]; /** Killed before its so many-th fs call that changes something (0: not so). */ nth: number }
const open = (at: string, dir: string) => openNode({ world: path.join(at, 'world'), dir: path.join(at, dir) }, { backupDir: path.join(at, 'backup'), recoveryCode: CODE });
const votes = async (s: any) => (await s.vault.forContract(SPEC.contractAddress).get('voter'))?.votes;

if (args[0] === 'child') {
  const o: Job = JSON.parse(args[1]), s = await open(o.at, o.dir), j = await s.join(SPEC); if (!j.ok) { process.send!({ says: `join ${j.advice.code}` }, () => process.exit(3)); await sleep(1e6); }
  if (o.nth) { let n = 0; for (const f of ['openSync', 'writeSync', 'fsyncSync', 'renameSync', 'linkSync', 'rmSync', 'unlinkSync'] as const) { const r: any = fs[f]; (fs as any)[f] = (...a: any[]) => { if ((f !== 'openSync' || a[1] !== 'r') && ++n === o.nth) process.kill(process.pid, 'SIGKILL'); return r(...a); }; } syncBuiltinESMExports(); }
  const c: any = (j as any).contract; for (const job of o.jobs) for (let i = 0; ; i++) {
    const r = await c.steps(job, { a: (q: any) => q.callTx.vote(job) }); if (r.ok) { await new Promise<void>((ok) => process.send!({ done: job }, () => ok())); break; }
    if (i > 80) { process.send!({ says: `${job}: never through: ${r.advice?.code} ${r.advice?.text}` }); break; } if (r.acknowledge && /acknowledge/.test(r.advice?.text ?? '')) await r.acknowledge(); if (i % 4 === 3) await s.recover(); await sleep(r.sendAgain ? 10 : 100);
  }
  await s.close(); process.send!({ end: true }, () => process.exit(0));
} else {
  const N = num('--stories', 10), END = Date.now() + num('--minutes', 4) * 60_000, SEED = num('--seed', 1), ALL = fs.mkdtempSync(path.join(fs.existsSync('/dev/shm') ? '/dev/shm' : '/tmp', 'cg-kill-')), kids = new Set<any>(); process.on('exit', () => { for (const k of kids) k.kill('SIGKILL'); fs.rmSync(ALL, { recursive: true, force: true }); });
  let told = 0, red = 0, kills = 0, starts = 0; const t0 = Date.now();
  for (let seed = SEED; told < N && Date.now() < END; seed++, told++) {
    const d = dice(seed), int = (a: number, b: number) => a + Math.floor(d() * (b - a + 1)), at = path.join(ALL, `${seed}`), bad: string[] = []; fs.mkdirSync(at);
    { const s = await open(at, 'data'), j = await s.joinAsNew(SPEC, { votes: 0, secret: 'mine' }); if (!j.ok) throw new Error(`the first start: ${j.advice.code}`); await s.close(); }
    const jobs = Array.from({ length: int(2, 5) }, (_, i) => `job-${i}`), done = new Set<string>(), many = int(1, 3), says: string[] = [];
    const lane = async (n: number) => { for (let life = 0; done.size < jobs.length && life < 12; life++) {
      const left = jobs.filter((x) => !done.has(x)), mine = d() < 0.5 ? left : [...left].reverse(), last = life >= 6, way = last ? 2 : int(0, 2), k = fork(HERE, ['child', JSON.stringify({ at, dir: 'data', jobs: mine, nth: way === 0 ? int(1, 900) : 0 })], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] }); kids.add(k); starts++; let err = '';
      k.stderr!.on('data', (b) => { err += b; }); k.on('message', (m: any) => { if (m.done) done.add(m.done); if (m.says) says.push(m.says); }); const t = way === 1 ? setTimeout(() => k.kill('SIGKILL'), int(200, 6000)) : undefined, stuck = setTimeout(() => { bad.push(`process ${n} does not end in 120 s`); k.kill('SIGKILL'); }, 120_000);
      const [code, sig] = await new Promise<[number | null, string | null]>((r) => k.once('exit', (c, s) => r([c, s]))); clearTimeout(t); clearTimeout(stuck); kids.delete(k); if (sig === 'SIGKILL') kills++; else if (code) bad.push(`a process ended with ${code}: ${err.slice(0, 600)} ${says.at(-1) ?? ''}`); await sleep(int(0, 300));
    } }; await Promise.all(Array.from({ length: many }, (_, i) => lane(i)));
    if (says.length) bad.push(...new Set(says)); if (done.size < jobs.length) bad.push(`not done: ${jobs.filter((x) => !done.has(x))}`); const landed = Object.keys(dirWorld(path.join(at, 'world')).read().landed).length; if (landed !== jobs.length) bad.push(`${jobs.length} jobs, and ${landed} took effect`);
    { const s = await open(at, 'data'); await s.recover(); const v = await votes(s); if (v !== landed) bad.push(`the state counts ${v}, the chain has ${landed}`); await s.close(); }
    { const s = await open(at, 'machine2'), v = await votes(s); if (v !== landed) bad.push(`a new machine from the backup counts ${v}, the chain has ${landed}`); await s.close(); }
    if (bad.length) { red++; console.log(`RED seed ${seed} (${many} processes, ${jobs.length} jobs): ${bad.join(' | ').slice(0, 900)}`); } else if (args.includes('--lines')) console.log(`ok seed ${seed}: ${many} processes, ${jobs.length} jobs`); fs.rmSync(at, { recursive: true, force: true });
  }
  console.log(`node-kill: ${told} stories from seed ${SEED}, ${starts} processes, ${kills} killed, in ${((Date.now() - t0) / 1000).toFixed(0)} s, ${red} red`); process.exit(red ? 1 : 0);
}
