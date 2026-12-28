// T3's line (라-새) of docs/COMPLETION-CRITERIA-V6.md: on the default way (a store, backup before the first request) a device that has passed the backup screen is lost
// and the new device has the recovery code and nothing else. Ten of ten: the state is back and the next call goes through; the person puts the code in once.
// Arm: lab/subjects/t3/cg-start-020-first.ts in the lab's in-process runner. The code is written down BEFORE the two calls, so nothing the person does later helps.
//   node test/measure/t3-ranew.ts [--rounds 10]       env: CG_020_DIST (the unpacked tgz)
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stateHash } from '../../src/index.ts';
import { FakeChain, hex } from '../../lab/engine/fake-chain.ts';
import { InProcessHost } from '../../lab/runners/fake.ts';
import type { LabRun } from '../../lab/engine/host.ts';
import { cgStart020FirstSubject } from '../../lab/subjects/t3/cg-start-020-first.ts';
import { CG_020_FROM } from '../../lab/subjects/t3/cg-start-020.ts';

const i = process.argv.indexOf('--rounds'), rounds = i > 0 ? Number(process.argv[i + 1]) : 10, root = mkdtempSync(path.join(tmpdir(), 'cg-ranew-')); let ok = 0; console.log(`package: ${CG_020_FROM.href}`);
for (let r = 1; r <= rounds; r++) {
  const chain = new FakeChain(), lab: LabRun = { chain, marker: `LAB-MARKER-${hex(12)}`, scope: 'lab-account-a', timing: { waitMs: 1500, pollMs: 2, ttlMarginMs: 120_000 }, contract: { address: hex(32), privateStateId: 'lab-ps', circuitId: 'increment' }, root: path.join(root, String(r)) }, host = new InProcessHost(cgStart020FirstSubject({ stateHash }), lab);
  const say: string[] = []; let good = false;
  try {
    const A = await host.open({ storage: host.newStorage('A') }), kept = await A.exportBackup!(), paper = JSON.parse(kept) as { file: string | null; code: string }; if (paper.file !== null) throw new Error('the new device was to have a code only');
    const c1 = await A.call(), c2 = await A.call(), had = await A.stateHash(); say.push(`calls ${c1.ok} ${c2.ok}`); await A.kill(); // never closed: the device is gone as it is
    // another machine shares no locks with the lost one, which in this process still has a last write under way: a lock table of its own (vault/locks.ts keeps one per process)
    delete (globalThis as any)[Symbol.for('@proof-kit/call-guard/vault:memoryLocks')];
    const B = await host.open({ storage: host.newStorage('B') }), before = await B.stateHash(); await B.importBackup!(kept); const back = await B.stateHash(), next = await B.call(); // the one thing done by hand: the code
    say.push(`before the code ${before === null ? 'nothing' : 'SOMETHING'}`, `state ${back === had && had !== null ? 'back' : 'NOT BACK'}`, `next call ${next.ok ? 'ok' : next.error}`); good = !!(c1.ok && c2.ok && before === null && had !== null && back === had && next.ok); await B.close();
  } catch (e: any) { say.push(String(e?.stack ?? e).slice(0, 300)); }
  if (good) ok++; console.log(`${good ? 'ok' : 'NOT OK'} round ${r}: ${say.join('; ')}`); await host.dispose().catch(() => {});
}
rmSync(root, { recursive: true, force: true }); console.log(`= {"raNewRounds":${rounds},"raNewOk":${ok}}`); process.exit(ok === rounds ? 0 : 1);
