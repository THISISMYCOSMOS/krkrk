// What the pieces (createCallGuard, FileJournalStore) say and do by themselves, without the start path. I262: no scopeNow is said once. I263: the lock of a process that
// stands still is its own for as long as it is there. I264: a folder that another computer has in use is said.   node test/pieces.unit.ts
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as core from '../src/index.ts';
import { levelPresence } from '../start/filelocks.ts';
import * as web from '../src/browser.ts';
import { fakeProviders, memoryWorld } from './start.fixture.ts';
import { chainOf } from './deploy.fixture.ts';

const HERE = fileURLToPath(import.meta.url), PW = 'Correct-Horse!7391', sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), ok = (s: string) => console.log(`ok ${s}`);
const [, , mode, arg] = process.argv;
if (mode === 'hold') { const j = new core.FileJournalStore(arg, PW, { holdStaleMs: 300 }), r = await j.hold('k'); console.log(r ? 'held' : 'busy'); process.stdin.resume(); process.stdin.once('data', () => { console.log(r!.lost!() ? 'lost' : 'mine'); process.exit(0); }); }
else if (mode === 'warn') {
  const w = memoryWorld(), said: string[] = []; process.removeAllListeners('warning'); process.on('warning', (x: any) => { if (x.code === 'CALL_GUARD_NO_SCOPE_NOW') said.push(x.message); });
  const make = (g: typeof core.createCallGuard, o: object) => g(fakeProviders(w, {}) as any, { journal: new core.MemoryJournalStore(), chain: chainOf(w), ...o } as any);
  if (arg === 'given') { make(core.createCallGuard, { scope: 'a', scopeNow: () => 'a' }); make(web.createCallGuard as any, { scope: 'a', scopeNow: () => 'a', liveness: { me: () => ({ run: 'x' }), alive: () => false, withLock: (_: string, f: any) => f() } }); }
  else { make(arg === 'web' ? web.createCallGuard as any : core.createCallGuard, { liveness: { me: () => ({ run: 'x' }), alive: () => false, withLock: (_: string, f: any) => f() } }); make(arg === 'web' ? web.createCallGuard as any : core.createCallGuard, { scope: 'a', oneProcess: true, liveness: { me: () => ({ run: 'x' }), alive: () => false, withLock: (_: string, f: any) => f() } }); }
  await sleep(20); console.log(JSON.stringify(said)); process.exit(0);
} else {
  const run = (...a: string[]) => spawn(process.execPath, [HERE, ...a], { stdio: ['pipe', 'pipe', 'ignore'] }), all = async (c: ReturnType<typeof run>) => { let s = ''; for await (const x of c.stdout) s += x; return s; }, line = (c: ReturnType<typeof run>) => new Promise<string>((r) => c.stdout.once('data', (x) => r(String(x).trim())));
  for (const how of ['node', 'web']) { const said = JSON.parse(await all(run('warn', how))); assert.equal(said.length, 1, `${how}: ${said.length} times`); assert.match(said[0], /scopeNow/); }
  assert.deepEqual(JSON.parse(await all(run('warn', 'given'))), []); ok('I262 a guard made without scopeNow says so once in a program, in Node and in the browser entry; with it nothing is said');

  if (process.platform === 'linux') {
    const dir = mkdtempSync(path.join(tmpdir(), 'cg-pieces-')); process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
    const c = run('hold', dir); try {
      assert.equal(await line(c), 'held'); c.kill('SIGSTOP'); await sleep(1_200); // four times as long as a hold lasts that nobody writes anew
      const j = new core.FileJournalStore(dir, PW, { holdStaleMs: 300 }); assert.equal(await j.hold('k'), null, 'taken from a process that stands still and is there: it can wake between its check and its write');
      c.kill('SIGCONT'); const said = line(c); c.stdin.write('x'); assert.equal(await said, 'mine');
      const d = run('hold', dir); assert.equal(await line(d), 'held'); d.kill('SIGSTOP'); await sleep(400); d.kill('SIGKILL'); await new Promise((r) => d.once('exit', r)); const r = await j.hold('k'); assert.ok(r, 'its end frees it at once'); await r!();
    } finally { c.kill('SIGKILL'); }
    ok('I263 the lock of a process that was stopped for longer than holdStaleMs stays its own; killed, it is free at once');
  }

  { // I264. The records of the other computer are of this one, under another name and another start of the machine
    const top = mkdtempSync(path.join(tmpdir(), 'cg-hosts-')); process.on('exit', () => rmSync(top, { recursive: true, force: true })); let said: string[] = []; process.removeAllListeners('warning'); process.on('warning', (x: any) => { if (x.code === 'CALL_GUARD_OTHER_HOST') said.push(x.message); });
    const two = async (dir: string, a: object, b: object, dead = false) => { said = []; const p = levelPresence(path.join(top, dir), dead ? 1e8 : 20, a); await p.me(); await levelPresence(path.join(top, dir), 20, b).me(); await sleep(150); return said; };
    const s1 = await two('a', { host: 'left', boot: 'b1' }, { host: 'right', boot: 'b2' }); assert.equal(s1.length, 1); assert.match(s1[0], /another computer right now \(left\)/);
    assert.deepEqual(await two('b', { host: 'c-1', boot: 'b1' }, { host: 'c-2', boot: 'b1' }), [], 'two containers of one machine');
    assert.deepEqual(await two('c', { host: 'left', boot: 'b1' }, { host: 'right', boot: 'b2' }, true), [], 'a record that nobody touches: that computer is off');
    ok('I264 a folder that is in use on another computer: the one that starts there says so; not for containers of one machine, nor for what a computer that is off left');
  }
}
