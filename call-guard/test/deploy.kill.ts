// deploy() across a SIGKILL, on disk (test/deploy.child.ts): the process is killed at each of these moments, the page is opened again,
// and then deploy() is pressed (once without having heard of the first, and once more). See SCENES for what must come out.
//   node test/deploy.kill.ts [--rounds N]
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { edit, expire, landed, sent, type Made } from './deploy.fixture.ts';
import { fileWorld } from './start.fixture.ts';

const here = path.dirname(fileURLToPath(import.meta.url)), i = process.argv.indexOf('--rounds'), ROUNDS = i > 0 ? Number(process.argv[i + 1]) : 1;
function child(...args: string[]) {
  const r = spawnSync(process.execPath, [path.join(here, 'deploy.child.ts'), ...args], { encoding: 'utf8', timeout: 60_000 });
  const lines = r.stdout.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return { status: r.status, signal: r.signal, stderr: r.stderr, steps: Object.fromEntries(lines.map((l) => [l.step, l])) as Record<string, any> };
}
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = path.join(dir, f); return statSync(p).isDirectory() ? files(p) : [p]; });

/** lands: the contract of the killed page is on chain in the end. then: what the world does between the kill and the next start. */
const SCENES: { at: string; lands: boolean; then?: 'expires' }[] = [
  { at: 'proving', lands: false },                         // nothing was sent
  { at: 'journaled', lands: true },                        // written, not handed over: the same bytes go at the next start (I47)
  { at: 'handed over', lands: true },                      // in a block, nobody told
  { at: 'in the pool', lands: true },                      // told to wait, then killed; the same bytes again, one contract
  { at: 'in the pool', lands: false, then: 'expires' },    // the pool lost it and its TTL passed
  { at: 'state stored', lands: true },                     // seen on chain: the first state is stored, the key is not
  { at: 'key stored', lands: true },                       // both stored, nobody told
];
let n = 0;
for (let round = 1; round <= ROUNDS; round++) for (const { at, lands, then } of SCENES) {
  const dir = mkdtempSync(path.join(tmpdir(), 'cg-deploy-kill-')), what = `killed: ${at}${then ? `, ${then}` : ''}`;
  try {
    const io = fileWorld(path.join(dir, 'chain.json')), cut = child(dir, 'deploy', at); assert.equal(cut.signal, 'SIGKILL', `${what}: ${cut.stderr}${JSON.stringify(cut.steps)}`); assert.equal(cut.steps.killed.at, at);
    const read = () => readFileSync(path.join(dir, 'made.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Made), [m] = read();
    for (const f of files(dir)) if (!/(made\.jsonl|chain\.json)$/.test(f)) { const raw = readFileSync(f, 'latin1'); assert.ok(!raw.includes(m.key.value) && !raw.includes(m.state.secret) && !f.includes(m.key.value), `${what}: a secret is on the disk as it is (${path.basename(f)})`); }
    if (then === 'expires') expire(io); edit(io, (w) => { w.landOnSubmit = true; });
    const a = child(dir, 'recover'); assert.equal(a.status, 0, a.stderr);
    if (at === 'proving' || then) {
      assert.deepEqual(a.steps.opened.recovered, [['dropped', 'did-not-land', true, m.address]], what); assert.deepEqual(a.steps.held, { step: 'held', held: [{ key: null, state: null }], open: 0 }, `${what}: nothing is left of it`);
    } else {
      if (at === 'journaled' || at === 'in the pool') assert.deepEqual(a.steps.opened.recovered, [['pending', 'checking', false, m.address]], `${what}: sent again, and not waited for (I300)`);
      assert.deepEqual((a.steps.waited ?? a.steps.opened).recovered, [['stored', 'deployed', false, m.address]], what); assert.deepEqual(a.steps.held.held, [{ key: m.key, state: m.state }], `${what}: its own key and state`);
    }
    // the person presses it again without having heard: never a second contract unasked
    if (lands) { const p = child(dir, 'press'); assert.equal(p.status, 0, p.stderr); assert.deepEqual([p.steps.press.ok, p.steps.press.code, p.steps.press.address, landed(io).length, sent(io).length], [false, 'deployed', m.address, 1, 1], what); assert.equal(p.steps.held.open, 0); }
    const q = child(dir, 'press'); assert.equal(q.status, 0, q.stderr); assert.equal(q.steps.press.ok, true, `${what}: ${JSON.stringify(q.steps.press)}`); assert.equal(landed(io).length, lands ? 2 : 1);
    assert.deepEqual(q.steps.held.held, read().map((x) => (landed(io).includes(x.tx) ? { key: x.key, state: x.state } : { key: null, state: null })), `${what}: every contract on chain has its key and state, the others nothing`); assert.equal(q.steps.held.open, 0); n++;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
console.log(`ok deploy() across SIGKILL, on disk: ${n}/${ROUNDS * SCENES.length} (${SCENES.map((s) => `${s.at}${s.then ? ` + ${s.then}` : ''} -> ${s.lands ? 'deployed' : 'gone'}`).join('; ')}); the next deploy() is held once for a landing nobody heard of`);
