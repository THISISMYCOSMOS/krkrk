// lab: every injection point of scenes 1–9 is actually reached (R-6), shown two ways:
//  A. proxy level: one plain submitCallTx through the proxy per point; the chain side shows exactly how far the call
//     got (proof asked or not, bytes accepted or not, state written or not) and probe.reached is set.
//  B. cell level: the call-guard and plain-sdk subjects through the real scene script on the in-process (@block) and
//     child-process (@kill) hosts (and Chromium @tab when PLAYWRIGHT_PATH is set): reached is true in every cell.
//  D. timing: the lab waits longer for a call than call-guard's default settling window, a long wait does not run chain
//     time past a TTL, and lab/cli.ts runs when started by itself (it once died on LAB_CLI before its first line).
//  C. a cell whose point is not reached is `unverified`, never ok (a subject that never proves); a call that
//     reports ok without the proxy is `not-run`.
//   node test/lab/injection.unit.ts [--log test/logs/lab-injection.txt]
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stateHash } from '../../src/index.ts';
import { FakeChain, countingBackend, hex } from '../../lab/engine/fake-chain.ts';
import { fakeSdk } from '../../lab/engine/fake-sdk.ts';
import { makeProxy, LabCut } from '../../lab/engine/proxy.ts';
import { MemoryKv } from '../../lab/engine/kv.ts';
import { SCENES, type LabSubject, type Point, type Method } from '../../lab/engine/contract.ts';
import { runCell, hashTable, CALL_TIMEOUT_MS } from '../../lab/engine/scenes.ts';
import { REFUSED_SETTLE_MS } from '../../src/guard.ts';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { builtinSubjects } from '../../lab/engine/reference/node.ts';
import { InProcessHost } from '../../lab/runners/fake.ts';
import { NodeKillHost } from '../../lab/runners/node-kill.ts';
import type { LabRun, Host } from '../../lab/engine/host.ts';

const out: string[] = [];
const say = (s: string) => { out.push(s); console.log(s); };
const POINTS = SCENES.filter((s) => s.point).map((s) => s.point!) as Point[];
assert.equal(POINTS.length, 9);
const opts = (addr: string) => ({ contractAddress: addr, privateStateId: 'ps', circuitId: 'increment', args: [] });

// ---- A. proxy level ----
for (const point of POINTS) {
  const chain = new FakeChain(); const counts: Record<string, number> = {}; const kv = new MemoryKv();
  const px = makeProxy({ backend: countingBackend(chain, counts), kv, method: 'block', point, waitMs: 500, pollMs: 1 });
  const sdk = fakeSdk({ marker: 'm', era: 'v9' }); const addr = `02${hex(8)}`;
  let err: any; try { await sdk.submitCallTx(px.providers, opts(addr)); } catch (e) { err = e; }
  if (point === 'indexer-cut') px.endOutage();
  assert.equal(px.probe.reached, true, `${point}: reached`);
  assert.ok(err, `${point}: the call did not complete`);
  const stored = await kv.get('ps');
  const w = { prove: counts.prove ?? 0, balance: counts.balance ?? 0, submit: counts.submit ?? 0, query: counts.queryTx ?? 0, accepted: chain.accepted(addr, 'ps'), stored: stored !== null };
  const expect: Record<Point, Partial<typeof w>> = {
    'before-prove': { prove: 0, submit: 0, accepted: 0, stored: false },          // the proof server was never asked
    'during-prove': { prove: 1, balance: 0, submit: 0, accepted: 0, stored: false }, // asked and answered, nothing after
    'before-submit': { prove: 1, balance: 1, submit: 0, accepted: 0, stored: false }, // submitTx entered, no bytes sent
    'after-submit': { submit: 1, accepted: 1, query: 0, stored: false },           // bytes accepted, cut before return
    'after-return': { submit: 1, accepted: 1, query: 0, stored: false },           // returned; the next provider call is cut
    'before-store': { submit: 1, accepted: 1, stored: false },                    // block seen, set not done
    'before-cleanup': { submit: 1, accepted: 1, stored: true },                   // set done, cut right after
    'indexer-cut': { submit: 1, accepted: 1, query: 0, stored: false },            // every indexer call failed before the indexer
    'wallet-submit-error': { submit: 1, accepted: 1, query: 0, stored: false },    // bytes accepted, then submitTx threw
  };
  for (const [k, v] of Object.entries(expect[point])) assert.equal((w as any)[k], v, `${point}: ${k} = ${(w as any)[k]}, want ${v}`);
  if (['before-prove', 'during-prove', 'before-submit', 'after-submit', 'after-return', 'before-store', 'before-cleanup'].includes(point)) assert.ok(err instanceof LabCut, `${point}: cut by the proxy (${err?.message})`);
  if (point === 'wallet-submit-error') assert.match(String(err?.message), /ECONNRESET/);
  if (point === 'indexer-cut') assert.match(String(err?.message), /503/);
  if (point === 'before-store' || point === 'before-cleanup') assert.ok(chain.landed(addr, 'ps') === 1, `${point}: the tx landed before the store step`);
  say(`ok A ${point.padEnd(20)} reached; chain side: ${JSON.stringify(w)}`);
}
// block: after a cut every provider call of that device throws
{
  const px = makeProxy({ backend: new FakeChain(), kv: new MemoryKv(), method: 'block', point: 'before-prove', waitMs: 100, pollMs: 1 });
  await assert.rejects(fakeSdk({ marker: 'm', era: 'v9' }).submitCallTx(px.providers, opts('02aa')), LabCut);
  await assert.rejects(px.providers.privateStateProvider.get('ps'), /blocked/); await assert.rejects(px.providers.indexer.genesis(), /blocked/);
  say('ok A block: after the cut the store and the indexer of that device throw too');
}
// one-shot: a reopened-style second call on the same proxy is not cut again
{
  const chain = new FakeChain(); const kv = new MemoryKv();
  const px = makeProxy({ backend: chain, kv, method: 'block', point: 'wallet-submit-error', waitMs: 500, pollMs: 1 });
  const sdk = fakeSdk({ marker: 'm', era: 'v9' });
  await assert.rejects(sdk.submitCallTx(px.providers, opts('02bb')), /ECONNRESET/);
  await sdk.submitCallTx(px.providers, opts('02bb'));
  assert.equal(chain.landed('02bb', 'ps'), 2); say('ok A the point fires once per opened device (the next call goes through)');
}

// ---- B. cell level ----
const root = mkdtempSync(path.join(tmpdir(), 'cg-lab-inj-'));
const lab: LabRun = { chain: new FakeChain(), marker: `LAB-MARKER-${hex(8)}`, scope: 'lab-account-a', timing: { waitMs: 1500, pollMs: 2, ttlMarginMs: 120_000 }, contract: { address: '02', privateStateId: 'lab-ps', circuitId: 'increment' }, root };
const table = hashTable(lab.marker, stateHash);
const subjects = builtinSubjects();
const methods: Method[] = ['block', 'kill'];
let chromium: any;
if (process.env.PLAYWRIGHT_PATH) { chromium = (await import('../../lab/runners/chromium.ts')).ChromiumHost; methods.push('tab'); }
else say('note: PLAYWRIGHT_PATH not set: @tab cells skipped here (run with PLAYWRIGHT_PATH=/opt/node-tools/node_modules/playwright/index.js)');
try {
  for (const name of ['call-guard', 'plain-sdk']) {
    const s = subjects[name];
    for (const m of methods) {
      const host: Host = m === 'block' ? new InProcessHost(s, lab) : m === 'kill' ? new NodeKillHost(s.name, lab) : await chromium.start(s.name, lab);
      try {
        for (const sc of SCENES.filter((x) => x.point)) {
          const r = await runCell({ lab, host, subject: s, table, spec: { scene: sc, method: m, run: 1 } });
          assert.equal(r.reached, true, `${r.id}: point not reached (${r.result} ${r.note})`);
          assert.notEqual(r.result, 'unverified');
          if (name === 'call-guard') assert.equal(r.result, 'ok', `${r.id}: ${r.result} ${r.note}`);
          say(`ok B ${r.id.padEnd(44)} reached, ${r.result} (chain ${r.counts.chain} / device ${r.counts.device} / calls ${r.counts.intended})`);
        }
      } finally { await host.dispose(); }
    }
  }

  // ---- C. unreached point -> unverified; ok without the proxy -> not-run ----
  const neverProves: LabSubject = { name: 'call-guard~never-proves', caps: { journal: true, durableStore: true, backup: false, tabs: true }, async open() {
    let n = 0; // the warm-up call "works" (so the scene gets to the cut), later calls refuse before any provider call
    return { call: async () => (n++ === 0 ? { ok: true } : { ok: false, error: 'refused before proving' }), recover: async () => ({ outcomes: [] }), stateHash: async () => null, close: async () => {} };
  } };
  {
    const host = new InProcessHost(neverProves, lab);
    for (const sc of SCENES.filter((x) => x.point)) {
      const r = await runCell({ lab, host, subject: neverProves, table, spec: { scene: sc, method: 'block', run: 1 } });
      assert.equal(r.reached, false, r.id); assert.equal(r.result, 'unverified', `${r.id}: ${r.result}`); assert.equal(r.red, false);
    }
    await host.dispose();
    say('ok C a subject that never reaches the points: all 9 cut cells unverified (never ok, not red, counted apart)');
  }
  {
    const bypass: LabSubject = { name: 'bypass', caps: { journal: false, durableStore: true, backup: false, tabs: false }, async open() {
      return { call: async () => ({ ok: true }), recover: async () => ({ outcomes: [] }), stateHash: async () => null, close: async () => {} };
    } };
    const host = new InProcessHost(bypass, lab);
    const r = await runCell({ lab, host, subject: bypass, table, spec: { scene: 'baseline', run: 1 } });
    await host.dispose();
    assert.equal(r.result, 'not-run', `${r.result} ${r.note}`); assert.equal(r.red, true);
    say(`ok C a call that reports ok without the proxy: not-run (red) — ${r.note}`);
  }
  {
    assert.ok(CALL_TIMEOUT_MS >= REFUSED_SETTLE_MS + lab.timing.waitMs + 20_000, `the lab gives a call ${CALL_TIMEOUT_MS} ms; call-guard's default window alone is ${REFUSED_SETTLE_MS} ms`);
    const c = new FakeChain(); const t0 = c.timeMs; const at = () => c.timeMs - t0;
    for (let k = 0; k < c.fastAsks; k++) await c.observe(['ab']);
    assert.equal(at(), c.fastAsks * c.tickMs, 'the first asks: a lab second each'); assert.ok(at() > c.blockMs * 10 && at() < c.ttlMs / 1.5, 'many blocks, well inside a TTL');
    const wall = Date.now(); while (Date.now() - wall < 300) { await c.queryTx('ab'); await new Promise((r) => setTimeout(r, 2)); }
    const slow = at() - c.fastAsks * c.tickMs, real = Date.now() - wall;
    assert.ok(slow >= 200 && slow <= real + 50, `after them chain time follows the wall clock: ${slow} ms in ${real} ms (2 ms polls would have been > 60 000)`);
    for (const again of [() => c.advance(0), () => c.balance({ stage: 'proven' } as any)]) { await again(); const b = at(); await c.observe(['ab']); assert.equal(at() - b, c.tickMs, 'a new step or the lab moving the clock: fast again'); }
    say(`ok D timing: ${CALL_TIMEOUT_MS / 1000} s per call > the default ${REFUSED_SETTLE_MS / 1000} s settling window; the first ${c.fastAsks} asks move chain time ${c.tickMs} ms each, then it follows the wall clock`);
    const cli = fileURLToPath(new URL('../../lab/cli.ts', import.meta.url));
    const o = execFileSync(process.execPath, [cli, 'lab', '--scenes', 'baseline', '--subjects', 'plain-sdk', '--out', path.join(root, 'cli')], { encoding: 'utf8' }); // throws on a non-zero exit
    assert.match(o, /exit 0/); say('ok D node lab/cli.ts lab started by itself: runs, exit 0');
  }
} finally { rmSync(root, { recursive: true, force: true }); }

say(`lab injection: all ${POINTS.length} points reached at proxy level and in every cell (${methods.map((m) => '@' + m).join(' ')}); unreached = unverified`);
const i = process.argv.indexOf('--log');
if (i > 0) { mkdirSync(path.dirname(process.argv[i + 1]), { recursive: true }); writeFileSync(process.argv[i + 1], `# node test/lab/injection.unit.ts (${new Date().toISOString()}, node ${process.version})\n${out.join('\n')}\n`); }
