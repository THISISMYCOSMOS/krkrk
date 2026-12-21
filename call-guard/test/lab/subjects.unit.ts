// lab subjects (C13 / C26 end criterion: "every adapter runs the 18 scenes once on the fake chain"):
//  A. the four new adapters (memory-sdk, journal-c, official-best, vault-guard-portable) through every scene once,
//     in-process (@block) for baseline + 1–18 and in a child process (@kill) for 1–9: never not-run / unverified /
//     incomplete, every injection point reached; per-cell results against what each design implies (fixed before the
//     10-run grid, after one trial run): vault-guard-portable all ok (asserted); journal-c loses only where it has no
//     lock or no backup; official-best and memory-sdk lose where the plain SDK has nothing to recover from.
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

// Expected losses (cell id without the subject); every other cell must be ok.
const AFTER_SUBMIT = ['cut-after-submit', 'cut-after-return', 'cut-before-store', 'indexer-cut', 'wallet-submit-error'];
const POINTS = SCENES.filter((s) => s.point).map((s) => s.name);
// scene 4 chain variants (lab/engine/scenes.ts CHAIN_VARIANTS): where the cut call never takes effect on chain, a
// subject that forgets it loses nothing; past-margin indexer staleness is beyond the assumption (lost for everyone, not red)
const NOTHING_LANDS = ['fail-fallible', 'fail-entirely', 'ttl-edge-out'].map((v) => `#${v}`);
const variantOf = (w: string) => (w.includes('#') ? w.slice(w.indexOf('#')) : '');
const PAST_MARGIN = (w: string) => w.endsWith('#indexer-stale-past-margin');
const LOSES: Record<string, (where: string) => boolean> = {
  'vault-guard-portable': PAST_MARGIN,
  'journal-c': (w) => PAST_MARGIN(w) || w.endsWith('#fail-entirely-relands') || ['device-store-wiped', 'device-two-tabs', 'move-pending-export'].includes(w),
  'official-best': (w) => (AFTER_SUBMIT.some((p) => w.startsWith(`${p}@`)) && !NOTHING_LANDS.includes(variantOf(w))) || ['device-store-wiped', 'device-two-tabs', 'move-pending-export', 'ledger-era-mismatch'].includes(w),
  // a reopen is a page reload: the Map is new. Not lost: baseline, and 15/16 (same device, nothing imported)
  'memory-sdk': (w) => !['baseline', 'move-stale-backup', 'move-foreign-backup#scope', 'move-foreign-backup#network'].includes(w),
};

try {
  // ---- A ----
  for (const name of Object.keys(LOSES)) {
    const s = subjects[name];
    const cells: CellRecord[] = [];
    for (const m of ['block', 'kill'] as Method[]) {
      const host: Host = m === 'block' ? new InProcessHost(s, lab) : new NodeKillHost(s.name, lab, { subjectModule: MODULE });
      try {
        if (m === 'block') cells.push(await runCell({ lab, host, subject: s, table, spec: { scene: 'baseline', run: 1 } }));
        for (const sc of SCENES) {
          if (m === 'kill' && !sc.point) continue;
          if (sc.point) for (const v of sc.variants ?? ['']) cells.push(await runCell({ lab, host, subject: s, table, spec: { scene: sc, method: m, variant: v, run: 1 } }));
          else for (const v of sc.variants ?? ['']) cells.push(await runCell({ lab, host, subject: s, table, spec: { scene: sc, variant: v, run: 1 } }));
        }
      } finally { await host.dispose(); }
    }
    const pointCells = SCENES.filter((x) => x.point).reduce((a, x) => a + (x.variants ?? ['']).length, 0); // 9 + 8 chain variants of scene 4
    assert.equal(cells.length, 1 + pointCells + 11 + pointCells, `${name}: ${2 + 2 * pointCells + 10} cells`);
    for (const c of cells) {
      const where = c.id.slice(name.length + 1);
      assert.ok(!['not-run', 'unverified', 'incomplete'].includes(c.result), `${c.id}: ${c.result} ${c.note}`);
      if (c.n >= 1 && c.n <= 9) assert.equal(c.reached, true, `${c.id}: point not reached`);
      const want = LOSES[name](where) ? 'lost' : 'ok';
      assert.equal(c.result, want, `${c.id}: ${c.result}, expected ${want} (chain ${c.counts.chain} device ${c.counts.device}) ${c.note}`);
      assert.equal(c.red, false, `${c.id} red`);
    }
    const lost = cells.filter((c) => c.result === 'lost').map((c) => c.id.slice(name.length + 1));
    say(`ok A ${name.padEnd(21)} ${cells.length} cells (baseline + 18 scenes @block, 1–9 @kill, scene 4 chain variants on both), reached every point; lost ${lost.length}: ${lost.join(' ') || '-'}`);
    if (name === 'vault-guard-portable') {
      const v = (sc: string) => cells.find((c) => c.scene === sc)!;
      assert.ok(v('device-store-wiped').outcomes.includes('conflict') && v('device-store-wiped').verdicts.includes('carried'), 'scene 11: conflict, then the backup carries the call');
      assert.deepEqual(v('move-pending-export').verdicts, ['carried']);
      assert.deepEqual(v('move-stale-backup').verdicts, ['older']);
      assert.ok(cells.filter((c) => c.scene === 'move-foreign-backup').every((c) => c.verdicts.includes('foreign')));
      say('ok A vault-guard-portable verdicts: 11 conflict -> carried -> stored, 14 carried -> stored, 15 older, 16 foreign (scope, network)');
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

say('lab subjects: 4 new adapters × (baseline + 18 scenes @block + 1–9 @kill) as designed; journal-c strong-C conditions hold; official-best uses the official export');
const i = process.argv.indexOf('--log');
if (i > 0) { mkdirSync(path.dirname(process.argv[i + 1]), { recursive: true }); writeFileSync(process.argv[i + 1], `# node test/lab/subjects.unit.ts (${new Date().toISOString()}, node ${process.version})\n${out.join('\n')}\n`); }
