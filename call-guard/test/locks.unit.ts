// The locks that are files (I220, I221): one owner at a time, whoever breaks a lock whose owner is gone, and owners that are threads.
//   node test/locks.unit.ts
// 1 is a search: another process does its whole step at every single file call of the first one's (node:fs is wrapped, so the
// order is exact). 2-4 are real processes and real worker threads.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fork, spawnSync } from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { hostname, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { FileJournalStore, InflightRegistry } from '../src/index.ts';

const HERE = fileURLToPath(import.meta.url), PW = 'locks-unit-password';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** A pid nobody has: of a process that ended. */
const deadPid = () => spawnSync(process.execPath, ['-e', '0']).pid;
const lock = (pid: number, extra: object = {}) => JSON.stringify({ pid, host: hostname(), run: 'gone', at: Date.now() - 10, n: globalThis.crypto.randomUUID(), ...extra });
const JOB = process.argv[2];

if (!isMainThread) {
  const { dir, what } = workerData, j = new FileJournalStore(dir, PW);
  if (what === 'hold') { const rel = await j.hold('k'); parentPort!.postMessage(!!rel); setInterval(() => {}, 1000); }
  if (what === 'try') { const rel = await j.hold('k'); parentPort!.postMessage(!!rel); await rel?.(); }
} else if (JOB === 'breaker') { // 2: everybody goes for the same dead lock at the same moment, over and over; who has it writes it down
  const [, , , dir, n] = process.argv, j = new FileJournalStore(dir, PW); let had = 0, two = 0;
  process.send!('ready');
  process.on('message', async ({ round }: any) => {
    const rel = await j.hold(`k${round}`);
    if (rel) { // (inside: a file only one can make)
      had++; const f = path.join(dir, `in-${round}`);
      try { fs.writeFileSync(f, '', { flag: 'wx' }); } catch { two++; }
      const until = performance.now() + 2; while (performance.now() < until) { /* the holder is at work */ }
      try { fs.unlinkSync(f); } catch { two++; } await rel();
    }
    process.send!({ round, had: !!rel, two }); if (round === Number(n) - 1) process.disconnect();
  });
} else await main();

async function main() {
  // 1. one breaks, and at each of its file calls two others come one after the other: never two that hold
  {
    const names = ['openSync', 'writeSync', 'closeSync', 'fsyncSync', 'linkSync', 'renameSync', 'unlinkSync', 'rmSync', 'readFileSync'] as const;
    const real = Object.fromEntries(names.map((n) => [n, fs[n]])) as Record<string, any>;
    let calls = 0, at = new Map<number, () => void>(), inside = false;
    for (const n of names) (fs as any)[n] = (...a: any[]) => { if (!inside) { const go = at.get(calls++); if (go) { inside = true; try { go(); } finally { inside = false; } } } return real[n](...a); };
    syncBuiltinESMExports();
    try {
      const dir = fs.mkdtempSync(path.join(tmpdir(), 'locks-search-')), pid = deadPid();
      const [a, b, c] = [1, 2, 3].map(() => new FileJournalStore(dir, PW)), f = path.join(dir, 'k.hold');
      let tried = 0, nobody = 0; const bad: string[] = [];
      const fresh = () => { for (const x of fs.readdirSync(dir)) if (x.startsWith('k.')) real.unlinkSync(path.join(dir, x)); fs.writeFileSync(f, lock(pid)); calls = 0; };
      fresh(); const alone = b.hold('k'); let points = calls; await (await alone)!(); // how many there are when nobody comes
      for (let i = 0; i < points; i++) for (let k = i; k < points; k++) {
        fresh();
        const got: (Promise<any> | undefined)[] = [];
        at = new Map([[i, () => { got[1] = a.hold('k'); if (k === i) got[2] = c.hold('k'); }], ...(k !== i ? [[k, () => { got[2] = c.hold('k'); }] as const] : [])]);
        got[0] = b.hold('k'); const mine = calls; at = new Map(); points = Math.max(points, mine); tried++; // (hold() is over when it returns)
        const rels = (await Promise.all(got)).filter(Boolean);
        if (rels.length > 1) bad.push(`${i}/${k}`);
        if (rels.length === 0) { const again = await a.hold('k'); if (again) await again(); else nobody++; } // whatever they left behind, the next one gets it
        for (const r of rels) await r().catch(() => {});
      }
      assert.ok(points > 5 && tried > 20, `only ${tried} orders were tried`);
      assert.deepEqual(bad, [], `two held the lock in ${bad.length} of ${tried} orders`);
      assert.equal(nobody, 0, 'the lock is left where nobody gets it any more');
      console.log(`ok F13: a dead owner's lock, broken by one while two others come at any of its file calls (${tried} orders): never two that hold it, and never nobody after`);
    } finally { Object.assign(fs, real); syncBuiltinESMExports(); }
  }

  // 2. four real processes at the same dead locks
  {
    const dir = fs.mkdtempSync(path.join(tmpdir(), 'locks-procs-')), N = 300, pid = deadPid(); new FileJournalStore(dir, PW);
    for (let r = 0; r < N; r++) fs.writeFileSync(path.join(dir, `k${r}.hold`), lock(pid));
    const kids = Array.from({ length: 4 }, () => fork(HERE, ['breaker', dir, String(N)]));
    const answers = kids.map((k) => { const seen: any[] = []; k.on('message', (m) => seen.push(m)); return seen; });
    const until = async (f: () => boolean) => { const end = Date.now() + 60_000; while (!f()) { assert.ok(Date.now() < end, 'the processes stopped answering'); await sleep(1); } };
    await until(() => answers.every((x) => x[0] === 'ready'));
    let none = 0;
    for (let round = 0; round < N; round++) { for (const k of kids) k.send({ round }); await until(() => answers.every((x) => x.at(-1)?.round === round)); if (!answers.some((x) => x.at(-1).had)) none++; }
    assert.equal(answers.reduce((s, x) => s + x.at(-1).two, 0), 0, 'two processes were inside at once');
    assert.ok(none < N / 10, `nobody got the lock in ${none} of ${N} rounds`);
    assert.deepEqual(fs.readdirSync(dir).filter((f) => /\.(stale|brk|tmp)/.test(f)), [], 'left over');
    console.log(`ok F13: 4 processes at ${N} dead locks at the same moment: never two inside, nothing left over (${none} rounds in which all of them had to come again)`);
  }

  // 3. threads of one process (F12): a pid is not enough
  {
    const dir = fs.mkdtempSync(path.join(tmpdir(), 'locks-threads-')), j = new FileJournalStore(dir, PW);
    const ask = (what: string) => { const w = new Worker(HERE, { workerData: { dir, what } }); return { w, got: new Promise<boolean>((ok, no) => { w.once('message', ok); w.once('error', no); }) }; };
    const mine = await j.hold('k'); assert.ok(mine);
    assert.equal(await ask('try').got, false, 'a worker took the lock this thread holds'); await mine!();
    const other = ask('hold'); assert.equal(await other.got, true, 'free again: the worker gets it');
    assert.equal(await j.hold('k'), null, 'this thread took the lock a worker holds');
    await other.w.terminate(); const after = await j.hold('k');
    if (process.platform === 'linux') { assert.ok(after, 'the lock of a thread that ended is free at once'); await after!(); }
    console.log('ok F12: a thread and its workers never hold one lock at once; the lock of a worker that was ended is free');
  }

  // 4. a pid that another program has by now (I221): on Linux the process's start time tells
  if (process.platform === 'linux') {
    const dir = fs.mkdtempSync(path.join(tmpdir(), 'locks-pid-')), j = new FileJournalStore(dir, PW), other = fork(HERE, ['breaker', dir, '1']); await new Promise((r) => other.once('message', r));
    fs.writeFileSync(path.join(dir, 'k.hold'), lock(other.pid!, { start: 't1', thread: `${other.pid}.1` })); const rel = await j.hold('k'); assert.ok(rel, 'the lock of a process that ended, whose pid another program has now, is not free'); await rel();
    fs.writeFileSync(path.join(dir, 'k.hold'), lock(other.pid!)); assert.equal(await j.hold('k'), null, 'an older version wrote no start time: it is taken for alive'); other.kill('SIGKILL');
    console.log('ok I221 a lock whose pid belongs to another program by now is free at once');
  }

  // 5. the coin registry's lock (coinCheck) is one of these too
  {
    const dir = fs.mkdtempSync(path.join(tmpdir(), 'locks-coins-')), file = path.join(dir, 'coins.json'), reg = new InflightRegistry(file), rec = (label: string, coin: string) => ({ label, pid: process.pid, at: Date.now(), ttl: Date.now() + 60_000, zswap: [coin], dust: [] });
    const soon = <T>(p: Promise<T>) => Promise.race([p, sleep(3_000).then(() => { throw new Error('the registry waits for a process that ended'); })]) as Promise<T>;
    fs.writeFileSync(`${file}.lock`, lock(deadPid())); assert.deepEqual(await soon(reg.claim(rec('a', 'c1'))), []);
    fs.writeFileSync(`${file}.lock`, ''); fs.utimesSync(`${file}.lock`, 1, 1); assert.deepEqual((await soon(reg.claim(rec('b', 'c1')))).map((c) => c.other.label), ['a']); // left by an older version
    await Promise.all(Array.from({ length: 20 }, (_, i) => new InflightRegistry(file).claim(rec(`n${i}`, `x${i}`)))); assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).length, 21, 'one wrote over another');
    await reg.release('a'); assert.deepEqual(await reg.claim(rec('b', 'c1')), []); assert.deepEqual(fs.readdirSync(dir), ['coins.json'], 'left over');
    console.log('ok F13 the coin registry: the lock of a process that ended is free at once; nobody writes over another; nothing left over');
  }
}
