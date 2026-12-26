// The locks of the Node start path (I222, start/filelocks.ts): Web Locks for processes and threads that share a folder.
//   node test/filelocks.unit.ts [seed]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { fork, type ChildProcess } from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileLocks, locksIn, type Presence } from '../start/filelocks.ts';

const HERE = fileURLToPath(import.meta.url), sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const JOB = process.argv[2], DIR = process.argv[3];
const until = async (f: () => boolean, what: string, ms = 20_000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) assert.fail(`never: ${what}`); await sleep(3); } };
/** One lock held until told: what a call is. */
const hold = (l: ReturnType<typeof fileLocks>, name: string, opts: any = {}) => { let let_go!: () => void; let had = false; const over = new Promise<void>((r) => { let_go = r; }); const done = l.request(name, opts, async (x) => { had = !!x; if (x) await over; return !!x; }); done.catch(() => {}); return { done, free: () => { let_go(); return done; }, has: () => had }; };

if (!isMainThread) { hold(fileLocks(workerData.dir), 'a'); setInterval(() => {}, 1000); const t = setInterval(async () => { if ((await fileLocks(workerData.dir).query!()).held?.some((x) => x.name === 'a')) { clearInterval(t); parentPort!.postMessage('has'); } }, 5); }
else if (JOB === 'crowd') { // readers and writers of one counter; a writer's work is two steps with a wait in between
  let seed = Number(process.argv[4]); const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  const l = fileLocks(DIR), at = (n: string) => path.join(DIR, `value-${n}`);
  for (let i = 0; ; i++) {
    const n = rnd() < 0.5 ? 'x' : 'y', write = rnd() < 0.5;
    await l.request(n, { mode: write ? 'exclusive' : 'shared', ...(rnd() < 0.2 ? { ifAvailable: true } : {}) }, async (lock) => {
      if (!lock) return;
      const seen = fs.readFileSync(at(n), 'utf8'); await sleep(rnd() * 2);
      if (fs.readFileSync(at(n), 'utf8') !== seen) process.send!({ bad: `${n} changed under a ${write ? 'writer' : 'reader'}` });
      if (write) { fs.appendFileSync(at(n), '.'); process.send!({ wrote: 1 }); }
    });
  }
} else if (JOB === 'cut') { // killed at its nth file call of one request
  const n = Number(process.argv[4]); let calls = 0, on = false; const l = fileLocks(DIR);
  await l.request('warm', {}, () => {});
  for (const f of ['openSync', 'writeSync', 'closeSync', 'linkSync', 'rmSync', 'readFileSync', 'readdirSync', 'writeFileSync'] as const) { const r: any = fs[f]; (fs as any)[f] = (...a: any[]) => { if (on && ++calls === n) process.kill(process.pid, 'SIGKILL'); return r(...a); }; }
  syncBuiltinESMExports(); on = true;
  await l.request('cut', {}, () => {}); on = false; process.send!({ calls }); process.disconnect();
} else if (JOB === 'hold') { const h = hold(fileLocks(DIR), 'a'); await until(h.has, 'the child gets its lock'); process.send!('has'); setInterval(() => {}, 1000); process.on('message', async () => { await h.free(); process.send!('freed'); }); }
else await main();

async function main() {
  const awake = setInterval(() => {}, 1000); // (whoever waits only for the word that its lock was stolen has nothing else open)
  const dirOf = (t: string) => fs.mkdtempSync(path.join(tmpdir(), `filelocks-${t}-`));
  const answer = (k: ChildProcess) => new Promise<any>((r) => k.once('message', r));

  // 1. the same answers as navigator.locks, for two that share only the folder
  {
    const dir = dirOf('rules'), ended = new Set<string>(); let n = 0;
    const one = (): { run: string; l: ReturnType<typeof fileLocks> } => { const run = String(++n).padStart(32, '0'); const p: Presence = { me: async () => run, isGone: async (r) => ended.has(r) }; return { run, l: locksIn(dir, p) }; };
    const A = one(), B = one(), C = one();
    const a = hold(A.l, 'k'); await until(a.has, 'the first one gets it');
    assert.equal(await B.l.request('k', { ifAvailable: true }, (x) => !!x), false, 'ifAvailable: not while another has it');
    const b = hold(B.l, 'k'), c = hold(C.l, 'k'); await sleep(60); assert.deepEqual([b.has(), c.has()], [false, false]);
    assert.deepEqual((await B.l.query!()).held, [{ name: 'k', mode: 'exclusive' }], 'query names who has it, not who waits');
    await a.free(); await until(() => b.has() || c.has(), 'the next one'); assert.deepEqual([b.has(), c.has()], [true, false], 'in line order');
    ended.add(B.run); await until(c.has, 'the owner before it is gone'); await c.free();
    const r1 = hold(A.l, 'k', { mode: 'shared' }), r2 = hold(C.l, 'k', { mode: 'shared' }); await until(() => r1.has() && r2.has(), 'readers together');
    const w = hold(A.l, 'k'); await sleep(40); const r3 = hold(C.l, 'k', { mode: 'shared' }); await sleep(60); assert.deepEqual([w.has(), r3.has()], [false, false], 'a reader does not go past a writer that waits');
    assert.equal(await C.l.request('k', { mode: 'shared', ifAvailable: true }, (x) => !!x), false);
    await r1.free(); await r2.free(); await until(w.has, 'the writer after the readers'); assert.equal(r3.has(), false); await w.free(); await until(r3.has, 'then the reader'); await r3.free();
    const v = hold(A.l, 's'); await until(v.has, 's'); const s = hold(C.l, 's', { steal: true }); await until(s.has, 'steal takes it at once');
    await assert.rejects(v.done, (e: any) => e.name === 'AbortError', 'whoever had it is told'); await s.free();
    assert.equal(await A.l.request('k', {}, async () => 7), 7); await assert.rejects(A.l.request('k', {}, async () => { throw new Error('mine'); }), /mine/); assert.equal(await B.l.request('k', { ifAvailable: true }, (x) => !!x), true, 'free after a callback that threw');
    assert.deepEqual(fs.readdirSync(path.join(dir, 'q')), [], 'nothing left over');
    console.log('ok I222 rules: exclusive, shared, ifAvailable, line order, query, steal; an owner that ended stands in nobody\'s way');
  }

  // 2. a crowd of real processes, some killed in the middle and replaced
  {
    const dir = dirOf('crowd'), kids: ChildProcess[] = []; let seed = Number(process.argv[2] ?? 1), wrote = 0, killed = 0; const bad: string[] = [];
    for (const n of ['x', 'y']) fs.writeFileSync(path.join(dir, `value-${n}`), '');
    const more = () => { const k = fork(HERE, ['crowd', dir, String(seed++)], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] }); k.on('message', (m: any) => { if (m.bad) bad.push(m.bad); if (m.wrote) wrote++; }); kids.push(k); return k; };
    for (let i = 0; i < 3; i++) more();
    const end = Date.now() + 12_000; let last = 0, lastAt = Date.now(), slow = 0;
    while (Date.now() < end) {
      await sleep(400); if (wrote > last) { slow = Math.max(slow, Date.now() - lastAt); last = wrote; lastAt = Date.now(); }
      if (killed < 12) { const k = kids.shift()!; k.kill('SIGKILL'); killed++; more(); }
    }
    const all = kids.map((k) => new Promise((r) => k.once('exit', r))); for (const k of kids) k.kill('SIGKILL'); await Promise.all(all);
    const l = fileLocks(dir); for (const n of ['x', 'y']) assert.equal(await Promise.race([l.request(n, {}, async () => 'free'), sleep(5_000)]), 'free', `the lock ${n} is stuck after its owners were killed`);
    assert.deepEqual(bad, []); assert.ok(wrote > 200 && slow < 5_000, `${wrote} writes, ${slow} ms without one`);
    console.log(`ok I222 crowd: 3 processes, readers and writers on two locks, ${killed} killed with -9 and replaced: ${wrote} writes, nothing changed under anybody who held it, never longer than ${slow} ms without a write`);
  }

  // 3. killed at every file call of one request: the next one has the lock soon
  {
    const dir = dirOf('cut'), l = fileLocks(dir); await l.request('cut', {}, () => {}); let n = 1, worst = 0;
    for (; ; n++) {
      const k = fork(HERE, ['cut', dir, String(n)], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] }); let through = false; k.once('message', () => { through = true; });
      await new Promise((r) => k.once('exit', r)); const t = performance.now();
      assert.equal(await Promise.race([l.request('cut', {}, async () => 'free'), sleep(5_000)]), 'free', `stuck after a kill at file call ${n}`); worst = Math.max(worst, performance.now() - t);
      if (through) break;
    }
    assert.ok(n > 8, `only ${n} places`); assert.deepEqual(fs.readdirSync(path.join(dir, 'q')).filter((f) => !f.endsWith('.tmp')), [], 'left over');
    console.log(`ok I222 cut: a process killed at each of the ${n - 1} file calls of a request: the next one has the lock within ${Math.ceil(worst)} ms`);
  }

  // 4. a paused process is not a dead one; a thread that was ended is
  {
    const dir = dirOf('pause'), l = fileLocks(dir), k = fork(HERE, ['hold', dir], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] }); await answer(k);
    k.kill('SIGSTOP'); const mine = hold(l, 'a'); await sleep(1_500); assert.equal(mine.has(), false, 'taken from a process that is only paused');
    k.kill('SIGCONT'); k.send('free'); await answer(k); await until(mine.has, 'after it let go'); await mine.free(); k.kill('SIGKILL');
    const w = new Worker(HERE, { workerData: { dir } }); await new Promise((r) => w.once('message', r));
    const m2 = hold(l, 'a'); await sleep(700); assert.equal(m2.has(), false, 'taken from a thread at work');
    const other = fork(HERE, ['hold', dir], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] }); let got = false; void answer(other).then(() => { got = true; }); await sleep(1_200); assert.equal(got, false, 'another process took it from a thread at work'); other.kill('SIGKILL');
    await w.terminate(); if (process.platform === 'linux') { await until(m2.has, 'the thread that had it was ended'); await m2.free(); }
    console.log('ok I222 a paused process keeps its lock, a worker thread at work keeps it from its own process and from others; one that was ended does not');
  }
  // 5. what a power cut leaves of the one that had it: any of its files is empty or not there
  {
    const files = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? files(path.join(d, x.name)) : [path.join(d, x.name)])).sort((a, b) => path.basename(a).replace(/[0-9a-f]{32}/g, '').localeCompare(path.basename(b).replace(/[0-9a-f]{32}/g, '')));
    const left = async () => { const dir = dirOf('left'), k = fork(HERE, ['hold', dir], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] }); await answer(k); const end = new Promise((r) => k.once('exit', r)); k.kill('SIGKILL'); await end; return dir; };
    const n = files(await left()).length; assert.ok(n >= 6);
    for (let i = 0; i < n; i++) for (const how of ['gone', 'empty']) { const dir = await left(), f = files(dir)[i]; if (how === 'gone') fs.rmSync(f); else fs.truncateSync(f, 0); const h = hold(fileLocks(dir), 'a'); await until(h.has, `the lock, when ${path.basename(f)} of the one that had it is ${how}`, 3_000); await h.free(); }
    console.log(`ok I222 any of the ${n} files a dead owner left is empty or not there (a power cut): the lock is free all the same`);
  }
  // 6. who was breaking the short lock of a dead one is gone too, or stands still: the next one finishes it, or waits without standing still itself
  {
    const run = (n: number) => String(n).padStart(32, '0'), gate = `${createHash('sha256').update('k').digest('hex').slice(0, 32)}.gate`, token = (r: string, n: string) => JSON.stringify({ run: r, n });
    for (const still of [false, true]) {
      const dir = dirOf('claim'), ended = new Set([run(8)]), l = locksIn(dir, { me: async () => run(1), isGone: async (r) => ended.has(r) }), q = (x: string) => path.join(dir, 'q', x); if (!still) ended.add(run(9));
      fs.writeFileSync(q(gate), token(run(8), 'dead-owner')); fs.writeFileSync(q(`${gate}.dead-owner.brk`), token(run(9), 'the-breaker')); // run 9 found run 8 gone and was cut there, or paused
      let ticks = 0; const t = setInterval(() => { ticks++; }, 5), h = hold(l, 'k');
      if (still) { await Promise.race([sleep(300), new Promise((r) => setImmediate(r)).then(() => sleep(300))]); assert.ok(ticks > 10, 'the event loop stands still'); assert.equal(h.has(), false, 'taken while another one is breaking it'); fs.rmSync(q(gate)); fs.rmSync(q(`${gate}.dead-owner.brk`)); }
      await until(h.has, still ? 'after the paused one went on' : 'the breaker is gone too', 5_000); clearInterval(t); await h.free(); assert.deepEqual(fs.readdirSync(path.join(dir, 'q')), [], 'left over');
    }
    console.log('ok I222 a process that ended while it broke the lock of another is no dead end; one that is paused there is waited for');
  }
  clearInterval(awake);
}
