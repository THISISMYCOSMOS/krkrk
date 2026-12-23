// The start path across a SIGKILL and a reload (test/start.child.ts on disk storage, fake chain in a file):
//   1. setup: join on an empty device -> state-missing (nothing written); joinAsNew -> votes 0
//   2. cut: SIGKILL right after the node accepted the tx -> next start recovers 'stored' (saved), votes 1, journal empty
//   3. precut: SIGKILL while the call is being built (before anything goes to the node) -> next start: 'dropped' (sendAgain true), votes unchanged
//   4. reload: the call is in the node's pool, not in a block; the tab exits cleanly (waiting, auto checking, sendAgain
//      false); the block comes; the next start recovers 'stored', votes 2
//   5. I50: after 2 and 4 the person presses the same button again without having heard: not sent, once ('already-done', the
//      votes stay), and the press after that goes. Another button goes at once, and the untold one is still held for its own
// The time a held press takes is printed (the price of one more press).
// Each cut is run ROUNDS times on fresh folders.   node test/start.kill.ts [--rounds N]
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const i = process.argv.indexOf('--rounds');
const ROUNDS = i > 0 ? Number(process.argv[i + 1]) : 3;

function child(dir: string, mode: string) {
  const r = spawnSync(process.execPath, [path.join(here, 'start.child.ts'), dir, mode], { encoding: 'utf8', timeout: 60_000 });
  const lines = r.stdout.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return { status: r.status, signal: r.signal, stderr: r.stderr, steps: Object.fromEntries(lines.map((l) => [l.step, l])) as Record<string, any> };
}
const expectRun = (c: ReturnType<typeof child>, what: string) => assert.equal(c.status, 0, `${what}: exit ${c.status} ${c.signal ?? ''}\n${c.stderr}`);

const med = (x: number[]) => [...x].sort((a, b) => a - b)[x.length >> 1];
const heldMs: number[] = [], sentMs: number[] = [];
/** I50: the first press after a landing nobody heard of is not sent; the votes stay; it says so and asks for one more press. */
function held(c: ReturnType<typeof child>, votes: number, what: string) {
  const h = c.steps.call; assert.deepEqual([h.ok, h.status, h.code, h.sendAgain, h.state.votes, h.open], [false, 'already-done', 'saved', false, votes, 0], `${what}: ${JSON.stringify(h)}`);
  heldMs.push(h.ms); sentMs.push(c.steps.again.ms);
}
let n = 0;
for (let round = 1; round <= ROUNDS; round++) {
  const dir = mkdtempSync(path.join(tmpdir(), 'cg-start-kill-'));
  try {
    const s = child(dir, 'setup'); expectRun(s, 'setup');
    assert.deepEqual(s.steps.join, { step: 'join', ok: false, code: 'state-missing' });
    assert.deepEqual(s.steps.joinAsNew.state, { votes: 0, secret: 'device-1' });

    const cut = child(dir, 'cut');
    assert.equal(cut.signal, 'SIGKILL', `cut: ${cut.stderr}`); assert.ok(cut.steps['node-accepted']);
    const a = child(dir, 'resume'); expectRun(a, 'resume after cut');
    assert.deepEqual(a.steps.recovered.recovered, [{ outcome: 'stored', code: 'saved', kind: 'show', sendAgain: false }]);
    held(a, 1, 'after the cut'); assert.equal(a.steps.again.ok, true); assert.deepEqual(a.steps.again.state, { votes: 2, secret: 'device-1' }); assert.equal(a.steps.again.open, 0);

    const pre = child(dir, 'precut');
    assert.equal(pre.signal, 'SIGKILL', `precut: ${pre.stderr}`); assert.ok(pre.steps['proving']);
    const b = child(dir, 'resume'); expectRun(b, 'resume after precut');
    assert.deepEqual(b.steps.recovered.recovered, [{ outcome: 'dropped', code: 'did-not-land', kind: 'show', sendAgain: true }]);
    assert.deepEqual(b.steps.call.state, { votes: 3, secret: 'device-1' }, 'the killed call never landed: only the resume call counts');
    assert.ok(b.steps.call.ok && !b.steps.again, 'a request that never landed is not held');

    const re = child(dir, 'reload'); expectRun(re, 'reload');
    assert.deepEqual([re.steps.call.ok, re.steps.call.status, re.steps.call.code, re.steps.call.kind, re.steps.call.sendAgain, re.steps.call.open], [false, 'waiting', 'checking', 'auto', false, 1]);
    assert.deepEqual(re.steps.call.state, { votes: 3, secret: 'device-1' });
    const chainFile = path.join(dir, 'chain.json'); const w = JSON.parse(readFileSync(chainFile, 'utf8'));
    for (const id of Object.keys(w.mempool)) w.landed[id] = 1000; w.mempool = {}; w.landOnSubmit = true;
    writeFileSync(chainFile, JSON.stringify(w));
    const c = child(dir, 'resume'); expectRun(c, 'resume after reload');
    assert.deepEqual(c.steps.recovered.recovered, [{ outcome: 'stored', code: 'saved', kind: 'show', sendAgain: false }]);
    held(c, 4, 'after the reload'); assert.deepEqual(c.steps.again.state, { votes: 5, secret: 'device-1' }, 'reload call saved (4), then the second press (5)');
    assert.equal(c.steps.again.open, 0);
    const cut2 = child(dir, 'cut'); assert.equal(cut2.signal, 'SIGKILL', `cut2: ${cut2.stderr}`); // lands (6), nobody is told
    const o = child(dir, 'other'); expectRun(o, 'another button after a cut');
    assert.deepEqual([o.steps.call.ok, o.steps.call.state.votes, o.steps.call.open, o.steps.again], [true, 7, 1, undefined], 'another request goes at once; the untold one stays beside it');
    const p = child(dir, 'resume'); expectRun(p, 'the same button after another one');
    held(p, 7, 'after another request'); assert.equal(p.steps.again.state.votes, 8); assert.equal(p.steps.again.open, 0);
    n++;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
console.log(`ok start path across SIGKILL after submit (stored), SIGKILL while building (dropped, sendAgain), and a reload while in the pool (waiting -> stored): ${n}/${ROUNDS} rounds, no landed call lost, no call counted twice; the same button after a landing nobody heard of: held once, ${heldMs.length}/${heldMs.length}, then sent; another button: sent at once, ${n}/${n} (a held press takes ${med(heldMs)} ms here, a sent one ${med(sentMs)} ms)`);
