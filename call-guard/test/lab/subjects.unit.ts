// lab subjects (C13 / C26 end criterion: "every adapter runs the scenes once on the fake chain"):
//  A. the four adapters (memory-sdk, journal-c, official-best, vault-guard-portable) and LAB3's three journal-c variants
//     (journal-c@level, journal-c+lock, journal-c@own-reader) through every scene once, in-process (@block) for baseline
//     + 1–26 (21 has no @block), and in a child process (@kill) for 1–9 (the four) and 21 (all seven): never not-run /
//     unverified / incomplete, every injection point reached; per-cell results against what each design implies (fixed
//     after one trial run, before the 10-run grid). LAB3: every scene makes the next call itself, so a subject that
//     blocks for a person is `stuck` (vault-guard-portable in 4#fail-fallible, 18#unlanded, 23: its person path clears
//     it, not red; 17: red, see EXPECT). journal-c loses where it has no lock, no backup, no account check, no network
//     check, no readable-journal check; official-best and memory-sdk lose where the plain SDK has nothing to recover from.
//  B. journal-c is the strong C (LAB-CONTRACT 1.3): its entry exists before the bytes leave and holds every tx id, the
//     TTL, the next and the previous state; recovery drops only past TTL + margin, cleans up a stored call without a
//     second write, and refuses to write over a store that moved ('conflict').
//  C. official-best's backup is the official format (midnight-private-state-export), imported with 'skip'.
//   node test/lab/subjects.unit.ts [--log test/logs/lab-grid-subjects.txt]
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stateHash } from '../../src/index.ts';
import { FakeChain, hex } from '../../lab/engine/fake-chain.ts';
import { SCENES, type Method } from '../../lab/engine/contract.ts';
import { runCell, hashTable, type CellRecord } from '../../lab/engine/scenes.ts';
import { nodeStorage } from '../../lab/engine/kv-node.ts';
import { InProcessHost } from '../../lab/runners/fake.ts';
import { NodeKillHost } from '../../lab/runners/node-kill.ts';
import type { LabRun, Host } from '../../lab/engine/host.ts';
import { subjects } from '../../lab/subjects/index.ts';

const MODULE = fileURLToPath(new URL('../../lab/subjects/index.ts', import.meta.url));
const out: string[] = [];
const say = (s: string) => { out.push(s); console.log(s); };
const root = mkdtempSync(path.join(tmpdir(), 'cg-lab-subj-'));
const lab: LabRun = { chain: new FakeChain(), marker: `LAB-MARKER-${hex(8)}`, scope: 'lab-account-a', timing: { waitMs: 1500, pollMs: 2, ttlMarginMs: 120_000 }, contract: { address: hex(32), privateStateId: 'lab-ps', circuitId: 'increment' }, root };
const table = hashTable(lab.marker, stateHash);

// Expected results (cell id without the subject); every other cell must be ok.
type R = 'ok' | 'lost' | 'stuck' | 'wrong-verdict';
const AFTER_SUBMIT = ['cut-after-submit', 'cut-after-return', 'cut-before-store', 'indexer-cut', 'wallet-submit-error'];
// scene 4 chain variants (lab/engine/scenes.ts CHAIN_VARIANTS): where the cut call never takes effect on chain, a
// subject that forgets it loses nothing; past-margin indexer staleness is beyond the assumption (lost for everyone, not red)
const NOTHING_LANDS = ['fail-fallible', 'fail-entirely', 'ttl-edge-out'].map((v) => `#${v}`);
const variantOf = (w: string) => (w.includes('#') ? w.slice(w.indexOf('#')) : '');
const PAST_MARGIN = (w: string) => w.endsWith('#indexer-stale-past-margin');
// LAB3 scenes beyond the assumption (Scene.beyond: comparison rows, lost for every subject so far): another program
// wrote the store (25#other), the journal file is cut in half (26)
const BEYOND = ['store-changed-outside@block#other', 'journal-unreadable@block'];
const of = (lost: (w: string) => boolean, more: Record<string, R> = {}) => (w: string): R => more[w] ?? (lost(w) ? 'lost' : 'ok');
// journal-c: no lock (two-tabs, 21), no backup (11, 14), no wait for a re-landing FailEntirely (4#fail-entirely-relands),
// no account check (19: #first writes A's call into B's store = wrong-verdict, #later the entry of A blocks B, conflict
// with nobody to resolve), no network check (20: a call of network Y dropped on X), no readable-journal check (26)
const JC_LOST = ['device-store-wiped', 'device-two-tabs', 'move-pending-export', 'network-detour@block', 'two-processes@kill', ...BEYOND];
const JC = (w: string) => PAST_MARGIN(w) || w.endsWith('#fail-entirely-relands') || JC_LOST.includes(w);
const JC_MORE: Record<string, R> = { 'account-switch@block#first': 'wrong-verdict', 'account-switch@block#later': 'stuck' };
const FALLIBLE: Record<string, R> = { 'cut-after-submit@block#fail-fallible': 'stuck', 'cut-after-submit@kill#fail-fallible': 'stuck', 'ledger-era-mismatch#unlanded': 'stuck', 'fail-fallible@block': 'stuck' };
const EXPECT: Record<string, (where: string) => R> = {
  // LAB3: undecidable (a FailFallible the chain will not settle; an era change on an unlanded call) blocks the next
  // call until a person resolves (drop / force discard) -> stuck, cleared in one round, not red. 17: the guard's
  // foreign entry blocks, discard clears it, then the vault refuses the store of the old network (VaultForeignNetwork-
  // Error); its own way out, archive() + rebaseNetwork(), empties the store: device 1 call, the lab's chain count 2
  // (the old network's call + the new one) -> stuck and red (finding, see lab/README.md LAB3)
  'vault-guard-portable': of((w) => PAST_MARGIN(w) || BEYOND.includes(w), { ...FALLIBLE, 'network-restart': 'stuck' }),
  'journal-c': of(JC, JC_MORE),
  // the same logic over the official Level store (per account)
  'journal-c@level': of(JC, JC_MORE),
  // + a lock around call and recover: two tabs / two processes no longer double-spend the state; in Node the lock is
  // a lock file without liveness, so a SIGKILLed holder leaves it behind (21#kill-holder lost; in Chromium Web Locks
  // are released, see the @tab grid)
  'journal-c+lock': of((w) => (JC(w) && !['device-two-tabs', 'two-processes@kill'].includes(w)) || w === 'two-processes@kill#kill-holder', JC_MORE),
  // + its own one-request indexer reader instead of the lab's consistent observe: an indexer catching up answers the
  // lookups at the height the request started at and the time at the height it reached -> dropped (24, not #replica)
  'journal-c@own-reader': of((w) => JC(w) || w === 'ttl-boundary-lag@block', JC_MORE),
  'official-best': of((w) => (AFTER_SUBMIT.some((p) => w.startsWith(`${p}@`)) && !NOTHING_LANDS.includes(variantOf(w))) || ['device-store-wiped', 'device-two-tabs', 'move-pending-export', 'ledger-era-mismatch'].includes(w)
    || ['account-switch@', 'network-detour@', 'ttl-boundary-lag@', 'two-processes@'].some((p) => w.startsWith(p)) || BEYOND.includes(w)),
  // a reopen is a page reload: the Map is new. Not lost: baseline, and 15/16 (same device, nothing imported)
  'memory-sdk': of((w) => !['baseline', 'move-stale-backup', 'move-foreign-backup#scope', 'move-foreign-backup#network'].includes(w)),
};
const RED = new Set(['vault-guard-portable/network-restart']);
const OLD_FOUR = new Set(['vault-guard-portable', 'journal-c', 'official-best', 'memory-sdk']);
const variants = (sc: { variants?: string[] }) => sc.variants ?? [''];

try {
  // ---- A ----
  for (const name of Object.keys(EXPECT)) {
    const s = subjects[name];
    const cells: CellRecord[] = [];
    for (const m of ['block', 'kill'] as Method[]) {
      const host: Host = m === 'block' ? new InProcessHost(s, lab) : new NodeKillHost(s.name, lab, { subjectModule: MODULE });
      try {
        if (m === 'block') cells.push(await runCell({ lab, host, subject: s, table, spec: { scene: 'baseline', run: 1 } }));
        for (const sc of SCENES) {
          const byMethod = !!(sc.point || sc.methods);
          if (byMethod && sc.methods && !sc.methods.includes(m)) continue;
          if (m === 'kill' && !((sc.point && OLD_FOUR.has(name)) || sc.name === 'two-processes')) continue;
          for (const v of variants(sc)) cells.push(await runCell({ lab, host, subject: s, table, spec: { scene: sc, ...(byMethod ? { method: m } : {}), variant: v, run: 1 } }));
        }
      } finally { await host.dispose(); }
    }
    const count = (f: (x: (typeof SCENES)[number]) => boolean) => SCENES.filter(f).reduce((a, x) => a + variants(x).length, 0);
    const blockCells = 1 + count((x) => !x.methods || x.methods.includes('block')); // baseline + 1–9 (scene 4: 9 cells) + 10–18 (11) + 19–26 @block (9)
    const killCells = (OLD_FOUR.has(name) ? count((x) => !!x.point) : 0) + count((x) => x.name === 'two-processes');
    assert.equal(cells.length, blockCells + killCells, `${name}: ${blockCells} + ${killCells} cells`);
    for (const c of cells) {
      const where = c.id.slice(name.length + 1);
      assert.ok(!['not-run', 'unverified', 'incomplete'].includes(c.result), `${c.id}: ${c.result} ${c.note}`);
      if (c.n >= 1 && c.n <= 9) assert.equal(c.reached, true, `${c.id}: point not reached`);
      const want = EXPECT[name](where);
      assert.equal(c.result, want, `${c.id}: ${c.result}, expected ${want} (chain ${c.counts.chain} device ${c.counts.device}) ${c.note}`);
      assert.equal(c.red, RED.has(c.id), `${c.id} red ${c.red}`);
      assert.ok(Number.isInteger(c.interventions) && c.interventions! >= (c.result === 'stuck' ? 1 : 0), `${c.id}: interventions ${c.interventions}`);
      if (c.result === 'stuck' && c.asserted && !c.red) assert.equal(c.human.after, 'ok', `${c.id}: an asserted stuck that is not red is cleared by the person`);
    }
    const by = (r: R) => cells.filter((c) => c.result === r).map((c) => c.id.slice(name.length + 1));
    const iv = cells.reduce((a, c) => a + (c.interventions ?? 0), 0);
    say(`ok A ${name.padEnd(21)} ${cells.length} cells (${blockCells} @block, ${killCells} @kill), reached every point; lost ${by('lost').length}: ${by('lost').join(' ') || '-'}${(['stuck', 'wrong-verdict'] as R[]).map((r) => (by(r).length ? `; ${r} ${by(r).length}: ${by(r).join(' ')}` : '')).join('')}; interventions ${iv}`);
    if (name === 'vault-guard-portable') {
      const v = (sc: string) => cells.find((c) => c.scene === sc)!;
      assert.ok(v('device-store-wiped').outcomes.includes('conflict') && v('device-store-wiped').verdicts.includes('carried'), 'scene 11: conflict, then the backup carries the call');
      assert.deepEqual(v('move-pending-export').verdicts, ['carried']);
      assert.deepEqual(v('move-stale-backup').verdicts, ['older']);
      assert.ok(cells.filter((c) => c.scene === 'move-foreign-backup').every((c) => c.verdicts.includes('foreign')));
      say('ok A vault-guard-portable verdicts: 11 conflict -> carried -> stored, 14 carried -> stored, 15 older, 16 foreign (scope, network)');
      const r17 = v('network-restart');
      assert.deepEqual(r17.human, { words: ['foreign'], actions: ['discard', 'archive-rebase'], after: 'lost' });
      say(`ok A vault-guard-portable 17 (LAB3 finding): foreign blocks the next call; discard, then archive() + rebaseNetwork() (the vault's own way out) empty the store: ${r17.note.slice(r17.note.indexOf('after the person'))}`);
    }
  }

  // ---- B. journal-c is the strong C ----
  {
    const s = subjects['journal-c'];
    const host = new InProcessHost(s, lab);
    lab.chain = new FakeChain(); lab.contract = { ...lab.contract, address: hex(32) };
    const key = `${lab.contract.address}:${lab.contract.privateStateId}`;
    const st = host.newStorage('strong');
    const d0 = await host.open({ storage: st }); assert.equal((await d0.call()).ok, true); await d0.close();
    const accepted0 = lab.chain.accepted(lab.contract.address, lab.contract.privateStateId);
    const d1 = await host.open({ storage: st, cut: { point: 'before-submit', method: 'block' } });
    assert.equal((await d1.call()).ok, false); await d1.close();
    const e: any = await nodeStorage(st).kv('journal-c').get(key);
    assert.ok(e, 'the entry exists although the bytes never left');
    assert.equal(lab.chain.accepted(lab.contract.address, lab.contract.privateStateId), accepted0, 'nothing reached the chain');
    assert.ok(Array.isArray(e.txIds) && e.txIds.length === 1 && typeof e.ttl === 'number' && e.next?.count === 2n && e.prev?.count === 1n && e.nextFp && e.prevFp, 'tx ids, TTL, next and previous state');
    say('ok B journal-c writes its entry before the bytes leave: tx ids, TTL, next state, previous state (+ fingerprints)');
    const d2 = await host.open({ storage: st });
    assert.deepEqual((await d2.recover()).outcomes, ['pending'], 'not seen, TTL not passed: kept');
    lab.chain.advance(lab.chain.ttlMs); // past TTL, not past TTL + margin
    assert.deepEqual((await d2.recover()).outcomes, ['pending'], 'inside the margin: still kept');
    lab.chain.advance(lab.timing.ttlMarginMs + 1_000);
    assert.deepEqual((await d2.recover()).outcomes, ['dropped'], 'past TTL + margin: dropped');
    assert.equal((await d2.call()).ok, true, 'the next call goes through');
    await d2.close();
    say('ok B journal-c drops a never-sent call only past TTL + margin (chain time), then the next call is ok');
    // a landed call over a store that moved: conflict, nothing written
    const d3 = await host.open({ storage: st, cut: { point: 'after-submit', method: 'block' } });
    assert.equal((await d3.call()).ok, false); await d3.close();
    await nodeStorage(st).kv('private-state').set(lab.contract.privateStateId, { count: 99n, secret: lab.marker, sk: new Uint8Array([1]) });
    const d4 = await host.open({ storage: st });
    lab.chain.advance(10_000);
    assert.deepEqual((await d4.recover()).outcomes, ['conflict']);
    assert.equal(((await nodeStorage(st).kv('private-state').get(lab.contract.privateStateId)) as any).count, 99n, 'the moved store is not overwritten');
    assert.ok(await nodeStorage(st).kv('journal-c').get(key), 'the entry is kept');
    await d4.close(); await host.dispose();
    say('ok B journal-c refuses to write a landed call over a store that moved since (conflict, entry kept, store unchanged)');
  }

  // ---- C. official-best backup is the official export ----
  {
    const s = subjects['official-best'];
    const host = new InProcessHost(s, lab);
    lab.chain = new FakeChain(); lab.contract = { ...lab.contract, address: hex(32) };
    const a = await host.open({ storage: host.newStorage('ob-a') }); assert.equal((await a.call()).ok, true);
    const file = await a.exportBackup!(); await a.close();
    const j = JSON.parse(file);
    assert.equal(j.format, 'midnight-private-state-export'); assert.deepEqual(Object.keys(j).sort(), ['encryptedPayload', 'format', 'salt']);
    assert.ok(!file.includes(lab.marker), 'the official export is encrypted');
    const b = await host.open({ storage: host.newStorage('ob-b') });
    assert.deepEqual((await b.importBackup!(file)).verdicts, ['imported']);
    assert.deepEqual((await b.importBackup!(file)).verdicts, ['skipped'], 'a second import keeps the device state');
    await b.close(); await host.dispose();
    say('ok C official-best backup = official PrivateStateExport (format, encryptedPayload, salt; marker absent), import skip keeps the device state');
  }
} finally { rmSync(root, { recursive: true, force: true }); }

say('lab subjects: 4 adapters × (baseline + 1–26 @block, 1–9 and 21 @kill) and 3 journal-c variants × (baseline + 1–26 @block, 21 @kill) as designed; journal-c strong-C conditions hold; official-best uses the official export');
const i = process.argv.indexOf('--log');
if (i > 0) { mkdirSync(path.dirname(process.argv[i + 1]), { recursive: true }); writeFileSync(process.argv[i + 1], `# node test/lab/subjects.unit.ts (${new Date().toISOString()}, node ${process.version})\n${out.join('\n')}\n`); }
