// P4 with a real kill: the importing device runs in a child process over an on-disk Level DB (classic-level, the
// Level provider's Node backend) and an on-disk FileJournalStore; at the nth run of a write step the child SIGKILLs
// itself (no finally, no flush). The parent then opens the same files with a new vault and guard and checks what
// test/portable.crash.ts checks: no next marker left, meta = H(state), a state from before / the backup / the carried
// call's next state, LOST = changed while the landed carried call is neither stored nor journaled, start-up
// reconcile() never drops it, the import run again finishes.
// Scenario: carried-newer (B holds an older point; A wrote on and has a call pending that landed).
//   node test/portable.kill.ts
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';
import { FakeNet, makeDevice, sk, A1, H, backupOf, doImport, rowOf, openPayload, type Device } from './portable.fixture.ts';
import { FileJournalStore } from '../src/index.ts';
import type { ImportContext } from '../portable/index.ts';

const JPW = 'journal-pass-word-1234';
const v = (n: number, tag = 'v') => ({ votes: BigInt(n), tag });
const FINAL = v(4), BEFORE = v(1);

function netFrom(dir: string): FakeNet {
  const n = new FakeNet(); const j = JSON.parse(readFileSync(join(dir, 'net.json'), 'utf8'));
  n.genesisHash = j.genesis; n.time = j.time; for (const t of j.landed) n.landed.set(t, 'SucceedEntirely');
  return n;
}
async function deviceB(dir: string, net: FakeNet, wrapCrash?: (s: string) => void, wrapJournal?: (j: any) => any): Promise<Device> {
  return makeDevice('B', net, { db: new ClassicLevel<string, string>(join(dir, 'b')) as never, journal: new FileJournalStore(join(dir, 'j'), JPW) as never, name: 'vault-B', crash: wrapCrash, wrapJournal });
}

// ---------------------------------------------------------------- child
if (process.argv[2] === 'setup') {
  const dir = process.argv[3];
  const net = new FakeNet();
  const a = await makeDevice('A', net);
  const b = await deviceB(dir, net);
  await a.vault.forContract(A1).set('s1', BEFORE);
  await a.vault.forContract(A1).set('s2', v(50, 'second key'));
  await doImport(b, (await backupOf(a)).file);
  await a.vault.forContract(A1).set('s1', v(3));
  const tx = 'abcdef01';
  await a.guard.open({ contractAddress: A1, privateStateId: 's1', circuitId: 'vote', txIds: [tx], ttl: new Date(net.time + 600_000), nextPrivateState: FINAL });
  writeFileSync(join(dir, 'backup.cgbackup'), (await backupOf(a)).file);
  writeFileSync(join(dir, 'net.json'), JSON.stringify({ genesis: net.genesisHash, time: net.time, landed: [tx] }));
  process.exit(0);
}
if (process.argv[2] === 'import') {
  const [dir, step, nthS] = process.argv.slice(3);
  const nth = Number(nthS);
  const counts: Record<string, number> = {};
  const hit = (s: string) => { counts[s] = (counts[s] ?? 0) + 1; if (s === step && counts[s] === nth) process.kill(process.pid, 'SIGKILL'); };
  const dev = await deviceB(dir, netFrom(dir), hit);
  const guard = {
    pending: () => dev.guard.pending(),
    open: async (spec: any) => { hit('open:before'); const r = await dev.guard.open(spec); hit('open:after'); return r; },
    reconcile: async () => { hit('reconcile:before'); return dev.guard.reconcile(); },
  };
  const port = { ...dev.port, importRecord: async (...a: Parameters<Device['port']['importRecord']>) => { hit('record:before'); await dev.port.importRecord(...a); hit('record:after'); } };
  await doImport(dev, readFileSync(join(dir, 'backup.cgbackup'), 'utf8'), undefined, { guard, vault: port } as Partial<ImportContext>);
  process.stdout.write(`COUNTS ${JSON.stringify(counts)}\n`);
  process.exit(0);
}

// ---------------------------------------------------------------- parent
const self = fileURLToPath(import.meta.url);
const run = (...args: string[]) => spawnSync(process.execPath, [self, ...args], { encoding: 'utf8', timeout: 120_000 });
const fresh = () => { const d = mkdtempSync(join(tmpdir(), 'cg-portable-kill-')); const r = run('setup', d); assert.equal(r.status, 0, r.stderr); return d; };

const d0 = fresh();
const dry = run('import', d0, 'none', '0');
assert.equal(dry.status, 0, dry.stderr);
const counts = JSON.parse(dry.stdout.split('COUNTS ')[1]) as Record<string, number>;
rmSync(d0, { recursive: true, force: true });
const points = Object.entries(counts).flatMap(([s, n]) => Array.from({ length: n }, (_, i) => [s, i + 1] as const));
console.log(`steps (dry run): ${JSON.stringify(counts)}`);
let kills = 0, lost = 0, bad = 0;
for (const [step, nth] of points) {
  const dir = fresh();
  const r = run('import', dir, step, String(nth));
  const killed = r.signal === 'SIGKILL';
  if (!killed) { console.log(`FAIL ${step}#${nth}: child was not killed (status ${r.status}, ${r.stderr.slice(0, 200)})`); bad++; continue; }
  kills++;
  const net = netFrom(dir);
  const b = await deviceB(dir, net);
  const k = sk(b, A1, 's1');
  const m = await b.port.meta({ kind: 'state', key: k, contractAddress: A1, privateStateId: 's1' });
  const raw = await b.vault.raw({ contractAddress: A1, privateStateId: 's1' });
  const s1 = await b.vault.forContract(A1).get('s1');
  const p = await openPayload(readFileSync(join(dir, 'backup.cgbackup'), 'utf8'));
  const backupH = p.contracts[0].points.find((x: any) => x.privateStateId === 's1').stateHash;
  const okMeta = !(raw.meta as any)?.next && (m?.stateHash ?? 'absent') === H(s1);
  const okState = [H(BEFORE), backupH, H(FINAL)].includes(H(s1));
  const entries = (await b.guard.pending()).entries.filter((e) => e.key === k).length;
  const isLost = H(s1) !== H(BEFORE) && H(s1) !== H(FINAL) && entries === 0;
  const rs = await b.guard.reconcile();
  const dropped = rs.some((x) => x.key === k && x.outcome === 'dropped');
  const rep = await doImport(b, readFileSync(join(dir, 'backup.cgbackup'), 'utf8'));
  const fin = await b.vault.forContract(A1).get('s1');
  const done = H(fin) === H(FINAL) && (await b.guard.pending()).entries.length === 0;
  const ok = okMeta && okState && !isLost && !dropped && done;
  if (isLost) lost++;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} SIGKILL at ${`${step}#${nth}`.padEnd(20)} s1=${H(s1) === H(BEFORE) ? 'before' : H(s1) === H(FINAL) ? 'final' : 'backup'} entry=${entries} meta=${okMeta ? 'settled' : 'BAD'} | start-up reconcile ${rs.filter((x) => x.key === k).map((x) => x.outcome).join(',') || '-'} | re-import ${rowOf(rep, k).verdict}${rowOf(rep, k).outcome ? `/${rowOf(rep, k).outcome}` : ''} -> ${done ? 'expected' : 'WRONG'}${isLost ? ' LOST' : ''}`);
  rmSync(dir, { recursive: true, force: true });
}
console.log(`\nP4 (real kill): ${kills}/${points.length} SIGKILLs, lost ${lost} (threshold 0), wrong ${bad}`);
if (bad || lost || kills !== points.length) process.exitCode = 1;
