// The Node start path for a server that keeps to docs/START-NODE.md: jobs that come at the same moment (I761), a new machine beside a backup file that nobody can read or that its device has left (I760),
// and how long a request waits for a slow place (I762).
//   node test/turns.unit.ts [part of a name]
import './fast-kdf.ts';
import './virtual-level.ts';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { StartSession } from '../start/node.ts';
import type { Hooks } from './start.fixture.ts';
import { CODE, SPEC, dirWorld, handed, openNode } from './node.fixture.ts';
import { tempDir } from './tmp.ts';

const only = process.argv[2], ok = (m: string) => console.log(`ok ${m}`), wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), want = (x: string) => !only || x.includes(only);
const place = () => { const at = tempDir('cg-turn-'), world = path.join(at, 'world'); mkdirSync(world); return { world, dir: path.join(at, 'data'), backupDir: path.join(at, 'backup') }; };
type At = ReturnType<typeof place>;
const open = (p: At, o: object = {}, timing: object = {}, hooks: Hooks = {}) => openNode({ world: p.world, dir: p.dir, hooks, env: { timing } as any }, { recoveryCode: CODE, backupDir: p.backupDir, ...o });
const first = async (s: StartSession) => { const j = await s.joinAsNew(SPEC, { votes: 0 }); assert.ok(j.ok, (j as any).advice?.text); return j.contract as any; };
const again = async (s: StartSession) => { const j = await s.join(SPEC); assert.ok(j.ok, (j as any).advice?.text); return j.contract as any; };
const code = (r: any) => (r.ok ? 'ok' : `${r.advice.code}${r.sendAgain ? ' again' : ''}`), landed = (p: At) => Object.keys(dirWorld(p.world).read().landed).length;
const votes = async (s: StartSession) => ((await (Object.getPrototypeOf(s.vault).forContract.call(s.vault, SPEC.contractAddress)).get('voter')) as any)?.votes;
/** "Code that tries again" of START-NODE. */
const byRule = async (f: () => Promise<any>) => { for (let n = 1; ; n++) { const r = await f(); if (r.ok || !r.sendAgain || r.advice.first || n > 40) return r; await wait(20 * n); } };
const all = (...l: Promise<any>[]) => Promise.all(l);

if (want('I820')) { // a session that was closed has no line: what is pressed then goes as in a browser, and what its caller tries again by the rule comes to an end
  let go!: () => void; const p = place(), hooks: Hooks = {}, s = await open(p, {}, {}, hooks), c = await first(s), job = (id: string) => c.steps(id, { pay: (x: any) => x.callTx.vote(7n) });
  hooks.prove = new Promise<void>((r) => { go = r; }); const a = c.callTx.vote(1n); await wait(50); let tries = 0; const b = byRule(() => { tries++; return c.callTx.vote(2n); }); await wait(50); void s.stop(); await wait(100); hooks.prove = undefined; go();
  assert.deepEqual((await all(a, b)).map(code), ['ok', 'ok']); assert.ok(tries > 1, 'the one in the line was not begun when it closed'); assert.equal(landed(p), 2);
  assert.deepEqual([code(await c.callTx.vote(3n)), code(await job('a')), code(await job('a'))], ['ok', 'ok', 'ok']); assert.equal(landed(p), 4);
  const t = await open({ ...p, dir: `${p.dir}-2` }); await again(t); assert.equal(await votes(t), 4, 'the backup has them all'); await t.close();
  ok('I820 a closed session: a request that waited says that it may be made again, and made again it goes; so does one that comes later');
}
if (want('I761')) {
  { const p = place(), s = await open(p), c = await first(s); // plain calls, one of them twice; and a batch
    assert.deepEqual((await all(c.callTx.vote(1n), c.callTx.vote(2n), c.callTx.vote(1n), c.batch([{ circuit: 'vote', args: [3n] }, { circuit: 'vote', args: [4n] }]), c.callTx.vote(2n))).map(code), ['ok', 'ok', 'previous-call-open', 'ok', 'previous-call-open']); assert.equal(landed(p), 3);
    // jobs of a queue whose arguments are the same: each is done once, and one that is delivered twice is no second one
    const job = (id: string) => c.steps(id, { pay: (x: any) => x.callTx.vote(7n) }), l = await all(job('a'), job('b'), job('a'), job('c')); assert.deepEqual(l.map(code), ['ok', 'ok', 'previous-call-open', 'ok']); assert.match(l[2].advice.text, /same request is already under way/); assert.equal(landed(p), 6);
    assert.deepEqual((await all(job('a'), job('b'), job('c'))).map(code), ['ok', 'ok', 'ok']); assert.equal(landed(p), 6, 'a job that is done was sent once more'); assert.equal(await votes(s), 6);
    // a step's own function that calls past the contract it was given hears so at once: it does not wait for itself
    const t = performance.now(); let past: any; await c.steps('d', { pay: async (x: any) => { past = await c.callTx.vote(8n); return x.callTx.vote(9n); } }); assert.equal(code(past), 'app-bug'); assert.ok(performance.now() - t < 20_000); await s.close(); }
  { // the one at the front takes too long: the others hear that they may be made again, and that works
    let go!: () => void; const p = place(), hooks: Hooks = {}, s = await open(p, {}, { turnMs: 300, waitMs: 600 }, hooks), c = await first(s); hooks.prove = new Promise<void>((r) => { go = r; }); const a = c.callTx.vote(1n); await wait(50);
    assert.deepEqual((await all(c.callTx.vote(2n), c.callTx.vote(1n), c.steps('j', { pay: (x: any) => x.callTx.vote(3n) }))).map(code), ['previous-call-open again', 'previous-call-open', 'previous-call-open again']); assert.equal(landed(p), 0);
    const b = byRule(() => c.callTx.vote(2n)); await wait(100); hooks.prove = undefined; go(); assert.deepEqual((await all(a, b)).map(code), ['ok', 'ok']); assert.equal(landed(p), 2);
    // closed while it waits: nothing of it is begun
    hooks.prove = new Promise<void>((r) => { go = r; }); const x = c.callTx.vote(4n); await wait(50); const y = c.callTx.vote(5n); await wait(20); void s.stop(); assert.equal(code(await y), 'not-sent again'); hooks.prove = undefined; go(); await x; assert.equal(landed(p), 3); await s.close(); }
  { // the one before it was sent and nobody knows yet whether it landed: another request may be made again, the same one not
    const p = place(), s = await open(p, {}, { waitMs: 300, turnMs: 300 }), c = await first(s); writeFileSync(path.join(p.world, 'hold'), ''); assert.equal(code(await c.callTx.vote(1n)), 'checking'); assert.equal(code(await c.callTx.vote(2n)), 'previous-call-open again'); assert.equal(code(await c.callTx.vote(1n)), 'checking'); assert.equal(new Set(handed(p.world)).size, 1, 'the same transaction at most'); void s.stop(); }
  { // two processes of one folder: whoever is turned away may be made again, and one job of both goes once
    const p = place(), s = await open(p), c = await first(s), t = await open(p), d = await again(t); assert.equal(code(await c.callTx.vote(0n)), 'ok');
    const l = await all(...[1n, 2n, 3n].flatMap((n) => [byRule(() => c.callTx.vote(n)), byRule(() => d.callTx.vote(n))])); assert.equal(landed(p), 4, `sent twice, or not: ${l.map(code)}`); await s.close(); await t.close(); }
  { // a question for a person is not answered by a request that was waiting when it was asked
    const p = place(), s = await open(p), c = await first(s); assert.equal(code(await c.callTx.vote(1n)), 'ok'); await s.stopKeepingBackup(); await s.close();
    const t = await open({ ...p, dir: `${p.dir}-2` }), d = await again(t); assert.deepEqual((await all(d.callTx.vote(2n), d.callTx.vote(3n), d.steps('k', { pay: (x: any) => x.callTx.vote(4n) }))).map(code), ['backup-gap', 'backup-gap', 'backup-gap']); assert.equal(landed(p), 1); assert.equal(code(await d.callTx.vote(2n)), 'ok'); await t.close(); }
  ok('I761 jobs at the same moment on one private state go one after the other, each once; one that waited too long, was in another process, or was closed says that it may be made again');
}

if (want('I810')) { // the wallet refused a step's call, which lands while another job stands in front of these steps: that job settles it and says so, and the step is done by it
  const p = place(), hooks: Hooks = {}, s = await open(p, {}, { refusedSettleMs: 1_500 }, hooks), c = await first(s), job = () => c.steps('j', { pay: (x: any) => x.callTx.vote(9n) }), hold = path.join(p.world, 'hold');
  writeFileSync(hold, ''); hooks.refuse = 'after-relay'; assert.equal(code(await job()), 'wallet-refused again'); hooks.refuse = undefined; assert.equal(new Set(handed(p.world)).size, 1);
  const l = all(c.callTx.vote(1n), job()); await wait(400); const w = dirWorld(p.world); for (const t of Object.keys(w.read().mempool)) writeFileSync(path.join(p.world, 'landed', t), ''); rmSync(hold); assert.deepEqual((await l).map(code), ['refused-landed again', 'ok']);
  assert.equal(new Set(handed(p.world)).size, 1, 'the step was made once more'); assert.equal(await votes(s), 1); await s.close();
  ok('I810 a step whose refused call lands while another job is in front of it is done by that call, and not made once more');
}

if (want('I760')) {
  const heard: string[] = []; process.on('warning', (w: any) => { if (w.code === 'CALL_GUARD_BACKUP') heard.push(w.message); });
  const file = (p: At, n = 0) => path.join(p.backupDir, readdirSync(p.backupDir)[n]), cut = (f: string) => { const b = readFileSync(f); writeFileSync(f, b.subarray(0, b.length >> 1)); return b; };
  /** The program of START-NODE on a new machine, started again and again: what the warnings, join() and each request say. */
  const runs = async (p: At, times = 3) => { const out: string[] = []; for (let i = 0; i < times; i++) { heard.length = 0; const s = await open({ ...p, dir: `${p.dir}-2` }); await wait(5); const j: any = await s.join(SPEC); out.push(`${heard.length} ${j.ok ? 'ok' : j.advice.code}`); if (j.ok) for (let k = 0; k < 3; k++) { const r = code(await j.contract.callTx.vote(BigInt(10 + i))); out.push(r); if (r === 'ok') break; } await s.close(); } return out; };
  { // the old machine was told of its damaged file, went on without it, and is lost: both files are there
    const p = place(), s = await open(p), c = await first(s); assert.equal(code(await c.callTx.vote(1n)), 'ok'); const bad = file(p); cut(bad); assert.deepEqual([code(await c.callTx.vote(2n)), code(await c.callTx.vote(2n))], ['backup-gap', 'ok']); await s.close(); heard.length = 0;
    assert.deepEqual(await runs(p, 1), ['1 ok', 'backup-gap', 'ok']); assert.ok(heard[0].includes(bad), heard[0]); assert.match(heard[0], /This device goes on from the newest backup that can be read/); assert.deepEqual(await runs(p), ['0 ok', 'ok', '0 ok', 'ok', '0 ok', 'ok']); assert.equal(landed(p), 6);
    const t = await open({ ...p, dir: `${p.dir}-2` }); await again(t); assert.equal(await votes(t), 6, 'it went on from the newest one'); await t.close(); }
  { // the one that cannot be read is the newer one: never without a word, and when it can be read it is heard of, and takeOver() brings it
    const p = place(), s = await open(p), c = await first(s); assert.equal(code(await c.callTx.vote(1n)), 'ok'); const name = file(p); await s.close();
    const b = await open({ ...p, dir: `${p.dir}-b` }), d = await again(b); assert.equal(code(await d.callTx.vote(2n)), 'ok'); await b.close(); const newer = readdirSync(p.backupDir).map((x) => path.join(p.backupDir, x)).find((x) => x !== name)!; const whole = cut(newer), n = handed(p.world).length;
    heard.length = 0; const t = await open({ ...p, dir: `${p.dir}-2` }); await wait(5); assert.equal(heard.length, 1); assert.ok(heard[0].includes(newer)); const e = await again(t); assert.equal(await votes(t), 1); assert.equal(code(await e.callTx.vote(3n)), 'backup-gap'); assert.equal(handed(p.world).length, n);
    writeFileSync(newer, whole); const r = await e.callTx.vote(3n); assert.equal(r.advice?.code, 'changed-elsewhere'); assert.equal(handed(p.world).length, n); assert.ok((await t.takeOver()).ok); assert.equal(await votes(t), 2); assert.equal(code(await e.callTx.vote(3n)), 'ok'); await t.close(); }
  { // the only one there is: said at each start, whatever it is called in the end
    const p = place(), s = await open(p), c = await first(s); assert.equal(code(await c.callTx.vote(1n)), 'ok'); await s.close(); const bad = file(p); cut(bad); assert.deepEqual(await runs(p), ['1 state-missing', '1 state-missing', '1 state-missing']); assert.ok(heard[0].includes(bad)); assert.match(heard[0], /before you join as new/); }
  { // its device does not back up there any more: the same dead end
    const p = place(), s = await open(p), c = await first(s); assert.equal(code(await c.callTx.vote(1n)), 'ok'); await s.stopKeepingBackup(); await s.close(); assert.deepEqual(await runs(p, 2), ['1 ok', 'backup-gap', 'ok', '0 ok', 'ok']); }
  ok('I760 a new machine goes on from the newest backup it can read, says at the start which file it could not, and stops the first request once; the only one: said at each start');
}

if (want('I762')) { // START-DETAILS: fileMs is for each answer
  const p = place(), rows = new Map<string, { text: string; version: string }>(); let n = 0, late = 0; const slow = async () => { await wait(late); };
  const backupStore = { get: async (id: string) => { await slow(); return rows.get(id) ?? null; }, put: async (id: string, text: string, o: any = {}) => { await slow(); const is = rows.get(id)?.version ?? null; if (o.ifVersion !== undefined && o.ifVersion !== is) return { ok: false, conflict: true }; rows.set(id, { text, version: `v${++n}` }); return { ok: true, version: `v${n}` }; } };
  const s = await open(p, { backupDir: undefined, backupStore }, { fileMs: 1_000 }), c = await first(s); assert.equal(code(await c.callTx.vote(1n)), 'ok'); late = 700; let t = performance.now(); assert.equal(code(await c.callTx.vote(2n)), 'ok'); assert.ok(performance.now() - t > 1_400, 'two answers, each within its time');
  late = 1e6; t = performance.now(); assert.equal(code(await c.callTx.vote(3n)), 'backup-first again'); assert.ok(performance.now() - t < 1_900, 'no answer: the time of one'); void s.stop();
  ok('I762 a request waits up to fileMs for each answer of the place, and stops after one that does not come');
}
process.exit(0);
