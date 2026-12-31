// The Node start path (start/node.ts) in real processes over one real folder, with the official Level store in it: killed with SIGKILL before a write, beside one
// another, stopped and woken, and on a second machine. What is asked is always the same: nothing took effect twice that was asked once, and what took effect is there.
//   node test/node.procs.unit.ts [name of a part]        ALL=1: killed before every write of a request, not at 12 of them (AT=5,6: at these)
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { fork, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import type { NodeEnvironment, StartSession } from '../start/node.ts';
import { CODE, SPEC, dirWorld, handed, openNode } from './node.fixture.ts';
import { said } from './backup-first.fixture.ts';
import type { Hooks } from './start.fixture.ts';

const HERE = fileURLToPath(import.meta.url), sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), ok = (m: string) => console.log(`ok ${m}`);
interface Place { world: string; dir: string; backupDir: string }

const open = async (w: Place, hooks: Hooks = {}, code = CODE, env: NodeEnvironment = {}) => openNode({ world: w.world, dir: w.dir, hooks, env }, { backupDir: w.backupDir, recoveryCode: code });
const stateOf = async (s: StartSession) => await s.vault.forContract(SPEC.contractAddress).get('voter') as any;
const contract = async (s: StartSession, first?: unknown) => { const j = first ? await s.joinAsNew(SPEC, first) : await s.join(SPEC); assert.ok(j.ok, `${(j as any).advice?.code} ${(j as any).error}`); return j.contract; };
/** How far the requests of this folder's processes are: handed over, and on the chain. */
const moved = (w: Place) => handed(w.world).length + Object.keys(dirWorld(w.world).read().landed).length;
/**
 * As an app that follows the advice: again when it may, and otherwise it waits for what onChange says. What it heard. It waits for as long as the processes beside it get on (each of their requests
 * can take seconds on a busy machine, and all of them may go first); it was never through when nothing has moved for a minute and 60 tries.
 */
async function follow(c: any, s: StartSession, w: Place, circuit: string, n: unknown, heard: string[] = []): Promise<string[]> {
  for (let i = 0, still = 0, was = -1, since = Date.now(); still < 60 || Date.now() - since < 60_000; i++, still++) {
    const r = await c.callTx[circuit](n); heard.push(said(r)); if (r.ok || r.status === 'already-done') return heard;
    const now = moved(w); if (now !== was) { was = now; still = 0; since = Date.now(); }
    if (!r.sendAgain && i % 3 === 2) await s.recover(); await sleep(r.sendAgain ? 5 : 80 + (i % 5) * 40);
  }
  throw new Error(`never through: ${heard.slice(-5).join(' | ')}`);
}
/** From now on this process is killed before its nth write (0: only counted). The files of the locks are not counted: test/filelocks.unit.ts has those. */
function killAt(at: number): { n: number; notes: number[] } {
  const c = { n: 0, /** Those that write down what is in the backup folder, or try whether it takes anything. */ notes: [] as number[], names: [] as string[] }, of = new Map<number, string>(), counts = (f: string) => !/[\\/]locks[\\/]/.test(f);
  for (const f of ['openSync', 'writeSync', 'writeFileSync', 'fsyncSync', 'renameSync', 'linkSync', 'rmSync', 'unlinkSync'] as const) {
    const r: any = fs[f]; (fs as any)[f] = (...a: any[]) => { const where = typeof a[0] === 'number' ? of.get(a[0]) ?? '' : String(a[0]); if ((f !== 'openSync' || /[wax+]/.test(String(a[1] ?? 'r'))) && counts(where)) { if (/backup-places|-new\.cgbackup/.test(where)) (c.notes.push(c.n + 1), process.env.NOTES && c.names.push(`${c.n + 1} ${f} ${where.slice(-70)}`)); if (++c.n === at) process.kill(process.pid, 'SIGKILL'); } const x = r(...a); if (f === 'openSync') of.set(x, where); return x; };
  }
  syncBuiltinESMExports(); return c;
}
const untouched = fs.writeFileSync, JOB = process.argv[2] ?? '';

// ---------------------------------------------------------------- what a child does
async function crowd(w: Place, who: string, n: number, tell: (m: any) => void) { const s = await open(w), c = await contract(s), heard: string[][] = []; for (let i = 0; i < n; i++) heard.push(await follow(c, s, w, 'vote', `${who}-${i}`)); await s.close(); tell({ heard }); }
if (!isMainThread) await crowd(workerData.w, workerData.who, workerData.n, (m) => parentPort!.postMessage(m));
else if (JOB.startsWith('child:')) {
  const w: Place = JSON.parse(process.argv[3]), arg = process.argv[4], tell = (m: any) => new Promise<void>((r) => process.send!(m, () => r()));
  if (JOB === 'child:cut') { // one request, killed before its nth write (0: only counted)
    const s = await open(w), c = await contract(s), k = killAt(Number(arg)), r = await c.callTx.vote('the one'); untouched(path.join(path.dirname(w.dir), 'told'), said(r)); await s.close(); await tell({ n: k.n }); process.exit(0);
  } else if (JOB === 'child:cutfirst') { // the very first start of all, and its first request
    const k = killAt(Number(arg)), s = await open(w); await follow(await contract(s, { votes: 0, secret: 'mine' }), s, w, 'vote', 'the one'); await s.close(); await tell(k); process.exit(0);
  } else if (JOB === 'child:beside') { const s = await open(w), c = await contract(s, { votes: 0, secret: 'mine' }); await tell({ heard: await follow(c, s, w, 'vote', 'beside') }); await s.close(); process.exit(0); // (the same, beside one that is killed)
  } else if (JOB === 'child:cuttake') { const s = await open(w), k = killAt(Number(arg)), r = await s.takeOver(); assert.ok(r.ok, r.advice.text); await s.close(); await tell(k); process.exit(0);
  } else if (JOB === 'child:cutstart') { const k = killAt(Number(arg)), s = await open(w); await tell({ n: k.n, votes: (await stateOf(s))?.votes }); process.exit(0); // (the start of a new machine, which takes over the backup)
  } else if (JOB === 'child:landed') { const s = await open(w, { afterSubmit: () => process.kill(process.pid, 'SIGKILL') }); await (await contract(s)).callTx.vote('the one'); }
  else if (JOB === 'child:first') {
    // between "nothing is here" and its first write of a state b and c wait until a has written its own and used it (2 s: with a lock between the processes a does not get that far)
    const used = path.join(path.dirname(w.dir), 'a-has-voted'); let once = arg === 'a';
    const slow = (made: any) => ({ ...made, copies: { ...made.copies, put: async (key: string, copy: any, kept: any) => { if (!once && copy.value?.secret) { once = true; for (const end = Date.now() + 2_000; !fs.existsSync(used) && Date.now() < end;) await sleep(5); } return made.copies.put(key, copy, kept); } } });
    const s = await open(w, {}, CODE, { wrap: slow }); await tell('ready'); await new Promise((r) => process.once('message', r));
    const c = await contract(s, { votes: 0, secret: arg }), heard = await follow(c, s, w, 'vote', arg); if (arg === 'a') untouched(used, ''); const st = await stateOf(s); await s.close(); await tell({ heard, secret: st.secret }); process.disconnect(); }
  else if (JOB === 'child:crowd') { await crowd(w, arg, Number(process.argv[5]), tell as any); process.disconnect(); }
  else if (JOB === 'child:restore') { await tell('ready'); await new Promise((r) => process.once('message', r)); const s = await open(w), st = await stateOf(s); await s.close(); await tell({ secret: st?.secret, votes: st?.votes }); process.disconnect(); }
  else if (JOB === 'child:press') { // the restore button, twice at once, with a file
    const s = await openNode({ world: w.world, dir: w.dir }, { backup: 'remind' }); await tell('ready'); await new Promise((r) => process.once('message', r)); const text = fs.readFileSync(arg, 'utf8');
    const rs = await Promise.all([s.restoreBackup(text, CODE), s.restoreBackup(text, CODE)]); await s.close(); await tell({ said: rs.map((r) => r.advice.code) }); process.disconnect();
  } else if (JOB === 'child:pause') { // stops itself in the middle of a request: when the node has it and nobody heard, or when it is about to save
    const s = await open(w, arg === 'handed over' ? { afterSubmit: () => process.kill(process.pid, 'SIGSTOP') } : {}), c = await contract(s); if (arg !== 'handed over') { let done = false; const r: any = fs.renameSync; (fs as any).renameSync = (...a: any[]) => { if (!done && Object.keys(dirWorld(w.world).read().landed).length === 2) { done = true; process.kill(process.pid, 'SIGSTOP'); } return r(...a); }; syncBuiltinESMExports(); }
    const r = await c.callTx.vote('the one'); await s.recover(); const st = await stateOf(s); await s.close(); await tell({ said: said(r), votes: st.votes }); process.disconnect();
  } else if (JOB === 'child:end') { const s = await open(w); await (await contract(s, { votes: 0 })).callTx.vote('the one'); await s.close(); await tell('closed'); process.disconnect(); } // (nothing else: the process ends by itself)
} else await main();

// ----------------------------------------------------------------
async function main() {
  let made = 0; const ALL = fs.mkdtempSync(path.join(tmpdir(), 'cg-procs-')); process.on('exit', () => fs.rmSync(ALL, { recursive: true, force: true }));
  const place = (): Place => { const at = path.join(ALL, String(++made)); fs.mkdirSync(at); return { world: path.join(at, 'world'), dir: path.join(at, 'data'), backupDir: path.join(at, 'backup') }; };
  const copyOf = (w: Place): Place => { const at = path.join(ALL, String(++made)); fs.cpSync(path.dirname(w.dir), at, { recursive: true }); return { world: path.join(at, 'world'), dir: path.join(at, 'data'), backupDir: path.join(at, 'backup') }; };
  const kids = new Set<ChildProcess>(); process.on('exit', () => { for (const k of kids) k.kill('SIGKILL'); });
  const child = (job: string, w: Place, ...args: string[]) => { const k = fork(HERE, [`child:${job}`, JSON.stringify(w), ...args], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] }); let err = ''; k.stderr!.on('data', (b) => { err += b; }); kids.add(k); const said: any[] = [], end = new Promise<{ code: number | null; signal: string | null }>((r) => k.once('exit', (code, signal) => { kids.delete(k); r({ code, signal }); })); k.on('message', (m) => { said.push(m); });
    return { k, said, end, err: () => err, /** ms: longer for one that follows others and ends by itself (follow()). */ async says(i = 0, ms = 60_000) { const t = Date.now() + ms; while (said.length <= i) { if (k.exitCode !== null || k.signalCode || Date.now() > t) assert.fail(`child ${job}: ended ${k.exitCode ?? k.signalCode} without a word: ${err.slice(-800)}`); await sleep(3); } return said[i]; } }; };
  /** On the disk what the chain has, and nothing under way. */
  const agrees = async (s: StartSession, w: Place, what: string) => { const st = await stateOf(s), landed = Object.keys(dirWorld(w.world).read().landed).length; assert.equal(st?.votes, landed, `${what}: the state counts ${st?.votes}, the chain has ${landed}`); };
  /** Transactions the node was handed (the same one again is the same one). */ const went = (w: Place) => new Set(handed(w.world)).size;
  const only = (name: string) => !JOB || JOB === name;
  const seed = async () => { const w = place(), s = await open(w); await (await contract(s, { votes: 0, secret: 'mine' })).callTx.vote('before'); await s.close(); return w; };

  if (only('cut')) { // killed before a write of one request
    const base = await seed(), all = (await child('cut', copyOf(base), '0').says()).n; assert.ok(all > 30, String(all));
    const points = process.env.AT ? process.env.AT.split(',').map(Number) : process.env.ALL ? Array.from({ length: all }, (_, i) => i + 1) : Array.from({ length: 12 }, (_, i) => 1 + Math.round((i * (all - 1)) / 11)); let sent = 0, told = 0, after = 0, gap = 0;
    const one = async (n: number) => {
      const w = copyOf(base), k = child('cut', w, String(n)), e = await k.end; if (e.signal !== 'SIGKILL') { assert.equal(e.code, 0, k.err()); return; }
      // its result was told, and the mark is gone: pressed again is one more. (Killed between the two, it is said once more: I206, and I322 writes down first that it was told.) Gone before the app had the result: F21 of docs/NOT-DONE.md, in src/guard.ts for every path; without F21 no gap is counted
      const heardIt = went(w) === 2 && !fs.readdirSync(path.join(w.dir, 'node-dapp-call-guard@undeployed', 'journal')).some((f) => f.endsWith('.entry')); if (heardIt && !fs.existsSync(path.join(path.dirname(w.dir), 'told'))) gap++;
      const s = await open(w); if (s.recovered.some((r) => r.advice.code === 'checking')) for (let i = 0; i < 100 && (await s.recover()).some((r) => r.advice.code === 'checking'); i++) await sleep(20); /* (I300: the start has sent it once more, and does not wait for its block) */ await agrees(s, w, `write ${n}`); const was = went(w) - 1; assert.ok(was <= 1, `write ${n}: ${was}`); sent += was; const heard = await follow(await contract(s), s, w, 'vote', 'the one'); if (heard.some((x) => /already-done/.test(x))) told++;
      assert.equal(went(w), heardIt ? 3 : 2, `write ${n}: "the one" went ${went(w) - 1} times (${heard.join(' | ')}), and its result was ${heardIt ? '' : 'not '}heard`); if (heardIt) after++; await agrees(s, w, `write ${n}, pressed again`); await s.close(); const other = await open({ ...w, dir: `${w.dir}-2` }); await agrees(other, w, `write ${n}, a new machine`); await other.close(); fs.rmSync(path.dirname(w.dir), { recursive: true, force: true });
    };
    const queue = [...points]; await Promise.all([0, 1].map(async () => { for (let n; (n = queue.shift());) await one(n); }));
    ok(`killed with SIGKILL before a write of a request, at ${points.length} of its ${all} writes (${sent} times it was on the chain already, ${told} times the next press said so, ${after} times the app had heard it${gap ? `, or was about to: ${gap} (F21)` : ''}): sent once, the state is what the chain has, on this machine and on a new one`);
  }

  if (only('newcut')) { // a new machine, killed while it takes over the backup by itself
    const base = await seed(), fresh = (w: Place): Place => ({ ...w, dir: `${w.dir}-2` }), all = (await child('cutstart', fresh(copyOf(base)), '0').says()).n; assert.ok(all > 30, String(all));
    const points = process.env.ALL ? Array.from({ length: all }, (_, i) => i + 1) : Array.from({ length: 10 }, (_, i) => 1 + Math.round((i * (all - 1)) / 9)), queue = [...points];
    await Promise.all([0, 1].map(async () => { for (let n; (n = queue.shift());) {
      const w = copyOf(base), b = fresh(w), k = child('cutstart', b, String(n)), e = await k.end; if (e.signal !== 'SIGKILL') { assert.equal(e.code, 0, k.err()); continue; }
      const s = await open(b); await agrees(s, w, `write ${n} of the first start`); assert.equal((await stateOf(s)).secret, 'mine'); const heard = await follow(await contract(s), s, b, 'vote', 'next'); assert.deepEqual(heard, ['ok'], `write ${n}: ${heard.join(' | ')}`); await s.close(); fs.rmSync(path.dirname(w.dir), { recursive: true, force: true });
    } }));
    ok(`a new machine killed with SIGKILL while it takes over the backup by itself, at ${points.length} of its ${all} writes: its next start finishes that, and requests go`);
  }

  if (only('firstcut')) { // I857: killed while the backup folder is set up for the first time. Nothing of this device was ever kept in it, so nothing is missing there afterwards
    const all: { n: number; notes: number[] } = await child('cutfirst', place(), '0').says(); assert.ok(all.notes.length >= 10, JSON.stringify(all)); const some = Array.from({ length: 4 }, (_, i) => 1 + Math.round((i * (all.n - 1)) / 3)), points = process.env.AT ? process.env.AT.split(',').map(Number) : process.env.ALL ? Array.from({ length: all.n }, (_, i) => i + 1) : [...new Set([...all.notes.slice(0, 14), ...some])];
    const cuts = points.flatMap((n) => (process.env.ALL || process.env.AT || n % 4 === 0 ? [{ n, two: false }, { n, two: true }] : [{ n, two: false }])), queue = [...cuts], stuck: string[] = [];
    await Promise.all([0, 1].map(async () => { for (let x; (x = queue.shift());) {
      const w = place(), what = `I857 write ${x.n} of the first start${x.two ? ', another process beside it' : ''}`, b = x.two ? child('beside', w) : undefined, k = child('cutfirst', w, String(x.n)), e = await k.end; if (b) { await b.says(0, 300_000); /* (follow(): it went, in the end) */ assert.equal((await b.end).code, 0, b.err()); } if (e.signal !== 'SIGKILL') assert.equal(e.code, 0, k.err());
      const s = await open(w), c = await contract(s, { votes: 0, secret: 'mine' }), heard: string[] = []; for (let i = 0; i < 4 && !heard.some((h) => /^ok|already-done/.test(h)); i++) { heard.push(said(await c.callTx.vote('the one'))); if (/checking|open/.test(heard.at(-1)!)) await s.recover(); await sleep(20); }
      if (!heard.some((h) => /^ok|already-done/.test(h))) stuck.push(`${what}: ${heard.join(' | ')}`); else { await agrees(s, w, what); const other = await open({ ...w, dir: `${w.dir}-2` }); await agrees(other, w, `${what}, a new machine`); await other.close(); } await s.close(); fs.rmSync(path.dirname(w.dir), { recursive: true, force: true });
    } })); assert.deepEqual(stuck, []);
    ok(`I857 a first start killed with SIGKILL at ${points.length} of its ${all.n} writes, ${cuts.filter((x) => x.two).length} times with another process beside it: the next one goes on, and its request goes`);
  }

  if (only('takecut')) { // I857: the same for takeOver(), on a machine that was in use and that another one went past
    const base = await seed(), there = await open({ ...base, dir: `${base.dir}-2` }); await (await contract(there)).callTx.vote('elsewhere'); await there.close();
    const all: { n: number } = await child('cuttake', copyOf(base), '0').says(), points = process.env.AT ? process.env.AT.split(',').map(Number) : process.env.ALL ? Array.from({ length: all.n }, (_, i) => i + 1) : Array.from({ length: 6 }, (_, i) => 1 + Math.round((i * (all.n - 1)) / 5)), queue = [...points];
    await Promise.all([0, 1].map(async () => { for (let n; (n = queue.shift());) {
      const w = copyOf(base), k = child('cuttake', w, String(n)), e = await k.end; if (e.signal !== 'SIGKILL') { assert.equal(e.code, 0, k.err()); continue; }
      const s = await open(w), c = await contract(s); let r = await c.callTx.vote('next'); if (r.advice?.first === 'takeOver') { const t = await s.takeOver(); assert.ok(t.ok, `I857 write ${n} of takeOver(): ${t.advice.text}`); r = await c.callTx.vote('next'); } assert.equal(said(r), 'ok', `I857 write ${n} of takeOver()`); await agrees(s, w, `write ${n} of takeOver()`); await s.close(); fs.rmSync(path.dirname(w.dir), { recursive: true, force: true });
    } }));
    ok(`I857 takeOver() killed with SIGKILL at ${points.length} of its ${all.n} writes: pressed again it is done, and requests go`);
  }

  if (only('first')) { // F11
    for (let i = 0; i < 2; i++) { const w = place(), ks = ['a', 'b', 'c'].map((x) => child('first', w, x)); for (const k of ks) await k.says(); for (const k of ks) k.k.send('go'); const rs = []; for (const k of ks) { rs.push(await k.says(1, 600_000)); assert.equal((await k.end).code, 0, k.err()); } assert.equal(new Set(rs.map((r: any) => r.secret)).size, 1, 'one of them wrote over the first state of another'); const s = await open(w); await agrees(s, w, `round ${i}`); assert.equal((await stateOf(s)).votes, 3); await s.close(); }
    ok('F11 three processes that take part for the first time in one new folder at the same moment, 2 rounds: one first state for all, and each of the three requests is in it');
  }

  if (only('crowd')) {
    const w = place(), s = await open(w); await contract(s, { votes: 0, secret: 'mine' }); await s.close(); const ks = ['a', 'b', 'c'].map((x) => child('crowd', w, x, '2')); for (const k of ks) { await k.says(0, 600_000); assert.equal((await k.end).code, 0, k.err()); }
    const t = await open(w); assert.equal(went(w), 6); assert.equal((await stateOf(t)).votes, 6); await t.close(); ok('three processes on one folder, 6 different requests side by side: each on the chain once, and each in the state');
    const v = place(), u = await open(v); await contract(u, { votes: 0, secret: 'mine' }); await u.close(); const ws = ['a', 'b'].map((who) => new Worker(HERE, { workerData: { w: v, who, n: 3 } })); await Promise.all(ws.map((x) => new Promise<void>((r, no) => { x.once('error', no); x.once('message', () => r()); }))); await Promise.all(ws.map((x) => x.terminate()));
    const x = await open(v); assert.equal(went(v), 6); assert.equal((await stateOf(x)).votes, 6); await x.close(); ok('F12 two worker threads of one process on one folder, 6 requests side by side: the same');
  }

  if (only('latecut')) { // I860: the same, by one whose first start found an empty folder; and two at once
    const base = await seed(), b0 = { ...base, dir: `${base.dir}-2` }, real = `${base.backupDir}.real`; fs.renameSync(base.backupDir, real); fs.mkdirSync(base.backupDir); await (await open(b0)).close(); fs.rmSync(base.backupDir, { recursive: true }); fs.renameSync(real, base.backupDir);
    const late = () => { const w = copyOf(base); fs.cpSync(b0.dir, `${w.dir}-2`, { recursive: true }); return { ...w, dir: `${w.dir}-2` }; }, all = (await child('cutstart', late(), '0').says()).n; assert.ok(all > 30, String(all));
    const points = process.env.ALL ? Array.from({ length: all }, (_, i) => i + 1) : Array.from({ length: 10 }, (_, i) => 1 + Math.round((i * (all - 1)) / 9)), queue = [...points];
    await Promise.all([0, 1].map(async () => { for (let n; (n = queue.shift());) {
      const b = late(), k = child('cutstart', b, String(n)), e = await k.end; if (e.signal !== 'SIGKILL') { assert.equal(e.code, 0, k.err()); continue; }
      const s = await open(b); await agrees(s, b, `write ${n}`); assert.equal((await stateOf(s))?.secret, 'mine', `write ${n}`); assert.deepEqual(await follow(await contract(s), s, b, 'vote', 'next'), ['ok'], `write ${n}`); await s.close(); fs.rmSync(path.dirname(b.dir), { recursive: true, force: true });
    } }));
    const b = late(), ks = [child('restore', b), child('restore', b)]; for (const x of ks) await x.says(); for (const x of ks) x.k.send('go'); for (const x of ks) { assert.deepEqual(await x.says(1), { secret: 'mine', votes: 1 }); assert.equal((await x.end).code, 0, x.err()); }
    ok(`I860 one whose first start found an empty folder, killed at ${points.length} of the ${all} writes with which it takes the backup later: its next start finishes that; two at once both have it`);
  }

  if (only('machine')) { // F4, and two processes of a new machine
    const w = await seed(), k = child('landed', w); assert.equal((await k.end).signal, 'SIGKILL', k.err()); assert.equal(went(w), 2, 'it is on the chain, and nobody was told');
    const b = { ...w, dir: `${w.dir}-2` }, ks = [child('restore', b), child('restore', b)]; for (const x of ks) await x.says(); for (const x of ks) x.k.send('go'); for (const x of ks) { assert.deepEqual(await x.says(1), { secret: 'mine', votes: 2 }, 'the new machine has what the chain has'); assert.equal((await x.end).code, 0, x.err()); }
    const s = await open(b), c = await contract(s); let r: any = await c.callTx.vote('the one'); assert.equal(r.status, 'already-done', said(r)); assert.equal(went(w), 2); r = await c.callTx.vote('the one'); assert.ok(r.ok, 'once: one more is one more'); await agrees(s, w, 'after it'); await s.close();
    ok('F4 the old machine was killed when its request was in a block: a new one (two processes that start at the same moment) has the state, stops the same request once, and says that it is done');
  }

  if (only('restore')) { // F32
    const w = await seed(), s = await open(w), f = await s.makeBackup(); assert.ok(f.ok); const file = path.join(ALL, 'a.cgbackup'); fs.writeFileSync(file, Buffer.from(await (f as any).file.arrayBuffer())); await s.close();
    const all: string[] = []; for (let i = 0; i < 3; i++) { const b = { ...place(), world: w.world }, ks = [child('press', b, file), child('press', b, file)]; for (const x of ks) await x.says(); for (const x of ks) x.k.send('go'); for (const x of ks) { const m = await x.says(1); assert.ok(m.said.every((c: string) => ['restored', 'backup-same', 'previous-call-open'].includes(c)), m.said.join()); all.push(...m.said); assert.equal((await x.end).code, 0, x.err()); } const t = await openNode({ world: b.world, dir: b.dir }, { backup: 'remind' }); assert.equal((await stateOf(t))?.secret, 'mine'); await agrees(t, b, `round ${i}`); await t.close(); }
    ok(`F32 the restore button pressed twice at once in each of two processes, 3 rounds: every press ends with a sentence (${[...new Set(all)].map((c) => `${all.filter((x) => x === c).length} ${c}`).join(', ')}), none with an error of the file system, and the state is there`);
  }

  if (only('pause')) for (const where of ['handed over', 'about to save']) { // stopped while another process goes on
    const w = await seed(), k = child('pause', w, where); const t = Date.now() + 20_000; while (!/^T/.test((() => { try { return fs.readFileSync(`/proc/${k.k.pid}/stat`, 'utf8').split(') ')[1]; } catch { return ''; } })())) { assert.ok(Date.now() < t && k.k.exitCode === null, `never stopped (${where}): ${k.err()}`); await sleep(5); }
    const s = await open(w), c = await contract(s), early: any = await Promise.race([c.callTx.vote('another'), sleep(5_000).then(() => 'waits')]); assert.equal(went(w) <= 3, true);
    k.k.kill('SIGCONT'); const m = await k.says(); assert.equal((await k.end).code, 0, k.err()); const heard = early !== 'waits' && early.ok ? ['ok'] : await follow(c, s, w, 'vote', 'another'); assert.ok(heard.length); await agrees(s, w, `stopped when ${where}`); assert.equal((await stateOf(s)).votes, 3); assert.equal(went(w), 3); await s.close(); ok(`a process stopped (SIGSTOP) when its request was ${where}, another one beside it (${early === 'waits' ? 'it waits' : said(early)}), then woken (${m.said}): both requests once, both in the state`);
  }

  if (only('end')) { const w = place(), k = child('end', w); await k.says(); const t = performance.now(), e = await Promise.race([k.end, sleep(3_000)]); assert.ok(e && (e as any).code === 0, `the process does not end after close(): ${k.err()}`); ok(`a program that calls close() ends by itself (${Math.round(performance.now() - t)} ms)`); }
  process.exit(0);
}
