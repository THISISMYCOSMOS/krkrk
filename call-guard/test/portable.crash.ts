// P4 (COMPLETION-CRITERIA-V2 4.3 ③): the import is cut at EVERY write step, the device restarts over the same storage,
// and no state is lost. A "write step" is each point where the import (or what it calls) writes: portable's own steps
// (before / after guard.open, before / after vault.importRecord, before guard.reconcile) and the vault's steps inside
// every write it makes (index, next marker, Level write, meta commit, after commit), counted occurrence by occurrence
// in a dry run, so a step that runs twice is cut at its first and at its second run. A cut makes the device dead: every
// later write of that instance (vault, journal) throws, as after a kill.
// After each cut, with a NEW vault and guard over the same Level DB and journal:
//   - V-I1: no next marker left, meta hash = H(state); generation never below the one before the import;
//   - every key holds the state from before, the backup's state, or the carried call's next state;
//   - LOST = a key changed by the import while the landed call it carries is neither stored nor journaled (V-I13);
//   - the app's start-up reconcile() never drops a landed call;
//   - the import run again finishes with the expected state (and the carried call stored).
//   node test/portable.crash.ts
import assert from 'node:assert/strict';
import { FakeNet, makeDevice, sk, test, finish, Crash, A1, H, backupOf, doImport, inspect, rowOf, type Device } from './portable.fixture.ts';
import { stateHash, type MemoryJournalStore } from './portable.src.ts';
import type { ImportChoice, ImportContext } from '../portable/index.ts';

const v = (n: number, tag = 'v') => ({ votes: BigInt(n), tag });
interface Scenario { name: string; a: Device; b: Device; file: string; choice?: 'allowRollback' | 'take' | 'allowDelete'; final: unknown; next?: unknown; landed?: string }

async function scenario(name: string): Promise<Scenario> {
  const net = new FakeNet();
  const a = await makeDevice('A', net), b = await makeDevice('B', net);
  await a.vault.forContract(A1).set('s1', v(1));
  await a.vault.forContract(A1).set('s2', v(50, 'second key'));
  const take = async () => (await backupOf(a)).file;
  switch (name) {
    case 'fresh': return { name, a, b, file: await take(), final: v(1) };
    case 'newer': { await doImport(b, await take()); await a.vault.forContract(A1).set('s1', v(2)); return { name, a, b, file: await take(), final: v(2) }; }
    case 'carried-fresh': { const p = await pendingCall(a, v(2)); net.landed.set(p.tx, 'SucceedEntirely'); return { name, a, b, file: await take(), final: v(2), next: v(2), landed: p.tx }; }
    case 'carried-newer': { await doImport(b, await take()); await a.vault.forContract(A1).set('s1', v(3)); const p = await pendingCall(a, v(4)); net.landed.set(p.tx, 'SucceedEntirely'); return { name, a, b, file: await take(), final: v(4), next: v(4), landed: p.tx }; }
    case 'rollback': { const f = await take(); await doImport(b, f); await b.vault.forContract(A1).set('s1', v(2)); await b.vault.forContract(A1).set('s1', v(3)); return { name, a, b, file: f, choice: 'allowRollback', final: v(1) }; }
    case 'take-carried': { await doImport(b, await take()); await b.vault.forContract(A1).set('s1', v(9, 'b')); await a.vault.forContract(A1).set('s1', v(2)); const p = await pendingCall(a, v(3)); net.landed.set(p.tx, 'SucceedEntirely'); return { name, a, b, file: await take(), choice: 'take', final: v(3), next: v(3), landed: p.tx }; }
    case 'delete': { await doImport(b, await take()); await a.vault.forContract(A1).remove('s1'); return { name, a, b, file: await take(), choice: 'allowDelete', final: null }; }
  }
  throw new Error(name);
}
async function pendingCall(a: Device, next: unknown) {
  const tx = `ab${Math.floor(Math.random() * 1e6).toString(16).padStart(6, '0')}`;
  await a.guard.open({ contractAddress: A1, privateStateId: 's1', circuitId: 'vote', txIds: [tx], ttl: new Date(a.net.time + 600_000), nextPrivateState: next });
  return { tx };
}
async function choicesFor(dev: Device, sc: Scenario): Promise<Record<string, ImportChoice>> {
  if (!sc.choice) return {};
  const k = sk(dev, A1, 's1');
  const r = rowOf(await inspect(dev, sc.file), k);
  const want = sc.choice === 'allowRollback' ? 'older' : sc.choice === 'take' ? ['diverged', 'unknown'] : 'allowDelete';
  const fits = sc.choice === 'allowDelete' ? r.needs === 'allowDelete' : Array.isArray(want) ? want.includes(r.verdict) : r.verdict === want;
  if (!fits) return {};
  return { [k]: sc.choice === 'allowRollback' ? { allowRollback: true, reason: 'p4', seen: r.seen! } : sc.choice === 'take' ? { take: 'backup', seen: r.seen! } : { allowDelete: true, seen: r.seen! } };
}

/** A cut controller: counts every step; at the nth run of `target` it throws and the device is dead from then on. */
function cutter(target: string | null, nth: number) {
  let dead = false; const counts: Record<string, number> = {};
  return {
    counts, dead: () => dead,
    hit(step: string) {
      if (dead) throw new Crash(`${step} (dead)`);
      counts[step] = (counts[step] ?? 0) + 1;
      if (step === target && counts[step] === nth) { dead = true; throw new Crash(step); }
    },
  };
}
/** The device that gets cut: vault steps and journal writes go through the cutter; portable's steps are wrapped. */
async function cutDevice(b: Device, c: ReturnType<typeof cutter>): Promise<{ dev: Device; ctx: Partial<ImportContext> }> {
  const wrapJ = (j: MemoryJournalStore) => ({
    get: (k: string) => j.get(k), list: () => j.list(),
    create: async (e: any) => { if (c.dead()) throw new Crash('journal (dead)'); return j.create(e); },
    put: async (e: any) => { if (c.dead()) throw new Crash('journal (dead)'); return j.put(e); },
    remove: async (k: string, id?: string) => { if (c.dead()) throw new Crash('journal (dead)'); return j.remove(k, id); },
  });
  const dev = await b.restart((s) => c.hit(s), wrapJ);
  const guard = {
    pending: () => dev.guard.pending(),
    open: async (spec: any) => { c.hit('open:before'); const r = await dev.guard.open(spec); c.hit('open:after'); return r; },
    reconcile: async () => { c.hit('reconcile:before'); return dev.guard.reconcile(); },
  };
  const port = { ...dev.port, importRecord: async (...args: Parameters<Device['port']['importRecord']>) => { c.hit('record:before'); await dev.port.importRecord(...args); c.hit('record:after'); } };
  return { dev, ctx: { guard, vault: port } };
}

const SCENARIOS = ['fresh', 'newer', 'carried-fresh', 'carried-newer', 'rollback', 'take-carried', 'delete'];
const table: string[] = [];
let cuts = 0, lost = 0, unrecovered = 0, droppedLanded = 0;

for (const name of SCENARIOS) {
  test(`P4 ${name}: cut at every write step`, async () => {
    // dry run: which steps run, how often
    const dry = await scenario(name);
    const c0 = cutter(null, 0);
    const d0 = await cutDevice(dry.b, c0);
    await doImport(d0.dev, dry.file, await choicesFor(dry.b, dry), d0.ctx);
    assert.deepEqual(H(await dry.b.vault.forContract(A1).get('s1')), H(dry.final), 'the uncut import reaches the expected state');
    const points = Object.entries(c0.counts).flatMap(([step, n]) => Array.from({ length: n }, (_, i) => [step, i + 1] as const));
    assert.ok(points.length >= 5, `steps seen: ${JSON.stringify(c0.counts)}`);
    for (const [step, nth] of points) {
      const sc = await scenario(name);
      const k = sk(sc.b, A1, 's1');
      const beforeS1 = await sc.b.vault.forContract(A1).get('s1');
      const beforeGen = (await sc.b.port.meta({ kind: 'state', key: k, contractAddress: A1, privateStateId: 's1' }))?.generation ?? 0;
      const ch = await choicesFor(sc.b, sc);
      const c = cutter(step, nth);
      const cut = await cutDevice(sc.b, c);
      await doImport(cut.dev, sc.file, ch, cut.ctx).catch(() => {});
      assert.ok(c.dead(), `${step}#${nth} was reached`);
      cuts++;
      // restart over the same storage
      const r = await sc.b.restart();
      const slot = { kind: 'state' as const, key: k, contractAddress: A1, privateStateId: 's1' };
      const m = await r.port.meta(slot);
      const raw = await r.vault.raw({ contractAddress: A1, privateStateId: 's1' });
      const s1 = await r.vault.forContract(A1).get('s1');
      assert.ok(!(raw.meta as any)?.next, `${step}#${nth}: V-I1 no next marker after the first access`);
      assert.equal(m?.stateHash ?? 'absent', H(s1), `${step}#${nth}: V-I1 meta hash = H(state)`);
      assert.ok((m?.generation ?? 0) >= beforeGen, `${step}#${nth}: generation went back`);
      const backupS1 = H(sc.final === null || sc.next ? null : sc.final);
      const allowed = new Set([H(beforeS1), H(sc.final), ...(sc.next ? [H(sc.next)] : []), backupS1]);
      if (sc.next) { const p = await (await import('./portable.fixture.ts')).openPayload(sc.file); const pt = p.contracts[0].points.find((x: any) => x.privateStateId === 's1'); allowed.add(pt.stateHash); }
      assert.ok(allowed.has(H(s1)), `${step}#${nth}: s1 holds a state from nowhere`);
      const entries = (await r.guard.pending()).entries.filter((e) => e.key === k);
      const changed = H(s1) !== H(beforeS1);
      const isLost = !!sc.landed && changed && H(s1) !== H(sc.next) && entries.length === 0;
      if (isLost) lost++;
      // the app starts: reconcile() first
      const rs = await r.guard.reconcile();
      if (sc.landed && rs.some((x) => x.key === k && x.outcome === 'dropped')) droppedLanded++;
      const after = H(await r.vault.forContract(A1).get('s1'));
      const left = (await r.guard.pending()).entries.filter((e) => e.key === k).length;
      // import again: it finishes
      const rep = await doImport(r, sc.file, await choicesFor(r, sc));
      const fin = await r.vault.forContract(A1).get('s1');
      const s2 = await r.vault.forContract(A1).get('s2');
      const ok = H(fin) === H(sc.final) && H(s2) === H(v(50, 'second key')) && (!sc.landed || (await r.guard.pending()).entries.length === 0);
      if (!ok) unrecovered++;
      table.push(`${name.padEnd(13)} ${`${step}#${nth}`.padEnd(20)} after-cut s1=${H(s1) === H(beforeS1) ? 'before' : H(s1) === H(sc.final) ? 'final' : sc.next && H(s1) === H(sc.next) ? 'next' : 'backup'} entry=${entries.length} | startup reconcile -> ${rs.filter((x) => x.key === k).map((x) => x.outcome).join(',') || '-'} s1=${after === H(beforeS1) ? 'before' : after === H(sc.final) ? 'final' : 'backup'} entry=${left} | re-import ${rowOf(rep, k).verdict}${rowOf(rep, k).outcome ? `/${rowOf(rep, k).outcome}` : ''} -> ${ok ? 'expected' : 'WRONG'}${isLost ? ' LOST' : ''}`);
      assert.ok(!isLost, `${step}#${nth}: LOST (changed, call landed, neither stored nor journaled)`);
      assert.ok(ok, `${step}#${nth}: the import run again did not finish: ${rep.rows.map((x) => `${x.verdict}/${x.outcome}`).join(' ')}`);
      void stateHash;
    }
  });
}

await finish('portable P4 cuts');
console.log(`\n${table.join('\n')}`);
console.log(`\nP4: ${cuts} cuts over ${SCENARIOS.length} imports; lost ${lost} (threshold 0), landed calls dropped by start-up reconcile ${droppedLanded}, imports not finished when run again ${unrecovered}`);
if (lost || unrecovered || droppedLanded) process.exitCode = 1;
