// Q4 / CONTRACTS 1.6 (MASTER-PLAN C23 threshold "1.6 = Q4 20/20"): the fake chain's genesis changes (a network restart,
// e.g. undeployed reset or a devnet wipe) while the vault holds states and the guard holds a pending journal entry.
// 20 rounds, each with fresh random states (plain, bigint, 'opaque', a tombstone, a signing key):
//   - the vault reads as 'foreign-network' (recorded = old genesis, current = new), a 'foreign-network' warning
//   - every state hash and generation unchanged; reads still give the values
//   - every write refused with VaultForeignNetworkError (set, remove, update, clear, clearAll, importPrivateStates,
//     importRecord, setSigningKey, removeSigningKey, clearSigningKeys), and not one raw row changed (nothing written,
//     nothing deleted, V-I9)
//   - the guard's pending entry: reconcile -> 'foreign', kept in the journal
// Mutant "망 검사 빼기" (the network check removed from the vault's write path, on a temporary copy of vault/): the same
// rounds must go red (writes go through, rows change).
//   node test/vault.q4.ts
// Log: test/logs/vault-q4.txt
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { MemoryJournalStore, createCallGuard, CallNotStoredError } from '../src/index.ts';
import * as realVault from '../vault/index.ts';
import { PW, ADDR_A, ADDR_B, G1, G2, CrashLevel, fakeChain, rawRows, type Env } from './vault.helpers.ts';

const here = path.dirname(new URL(import.meta.url).pathname);
const ROUNDS = 20;
const out: string[] = [];
const log = (s: string) => { console.log(s); out.push(s); };
type VaultMod = typeof realVault;

/** One round on the given vault module. Returns the list of broken expectations (empty = the round passed). */
async function round(mod: VaultMod, i: number): Promise<{ broken: string[]; detail: string }> {
  const broken: string[] = [];
  const expect = (ok: boolean, what: string) => { if (!ok) broken.push(what); };
  const e: Env = { db: new CrashLevel(), locks: mod.memoryLocks(), chain: fakeChain(G1), events: [] };
  const open = () => mod.createVault({ name: 'vt', accountId: 'acct-1', password: () => PW, networkId: 'undeployed', chain: e.chain, locks: e.locks, levelFactory: () => e.db as any, signingKeys: 'include', onEvent: (ev) => e.events.push(ev) });
  // ---- on the old network: states, a tombstone, a signing key, and a call whose tx never lands (pending entry)
  const v = await open();
  const r = randomBytes(8).toString('hex');
  const values: Record<string, unknown> = {
    plain: { note: 'q4-' + r, n: i },
    big: { votes: BigInt('0x' + r) },
    opaque: { m: new Map([[r, i]]) },              // outside I26: 'opaque', still stored and counted (V-I8)
  };
  for (const [id, s] of Object.entries(values)) await v.forContract(ADDR_A).set(id, s);
  await v.forContract(ADDR_B).set('gone', { x: i }); await v.forContract(ADDR_B).remove('gone');
  await v.setSigningKey(ADDR_B, { tag: 'schnorr', value: randomBytes(32).toString('hex') } as any);
  await v.forContract(ADDR_A).set('vote', { votes: BigInt(i) });
  const journal = new MemoryJournalStore();
  const chainFor = () => ({ genesis: e.chain.genesis, observe: async () => ({ time: new Date(), network: e.chain.g, found: null }) });
  const sdk = {
    createUnprovenCallTx: async (p: any, o: any) => { const cur: any = await p.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId); return { private: { nextPrivateState: { votes: cur.votes + 1n }, unprovenTx: { id: randomBytes(32).toString('hex'), ttl: Date.now() + 600_000 } } }; },
    submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx),
    inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
  };
  const liveness = { me: () => ({ pid: process.pid, host: 'test', run: 'r' + i }), alive: () => false, withLock: (k: string, fn: () => Promise<any>) => e.locks.request(`call-guard:${k}`, {}, fn) };
  const guardOn = (vv: any) => createCallGuard({ privateStateProvider: vv, midnightProvider: { submitTx: async (f: any) => f.id } } as any, { journal, chain: chainFor(), sdk, liveness, scope: 'acct-1', pollMs: 2, waitMs: 20 } as any);
  const c = await guardOn(v).callTx({ contractAddress: ADDR_A, privateStateId: 'vote', circuitId: 'vote', args: [] }).then(() => 'stored', (x) => x instanceof CallNotStoredError ? 'notstored:' + x.outcome : 'error:' + (x as Error).message);
  expect(c === 'notstored:pending', `the call before the restart is left pending (got ${c})`);
  const ids = [...Object.keys(values), 'vote'];
  const before = new Map<string, { gen: number; hash: string }>();
  for (const id of ids) { const m = await v.meta(ADDR_A, id); before.set(id, { gen: m!.generation, hash: m!.stateHash }); }
  const goneBefore = await v.meta(ADDR_B, 'gone');
  const rowsBefore = await rawRows(e);

  // ---- the network restarts: new genesis. A new tab opens the vault.
  e.chain.g = G2; e.events.length = 0;
  const v2 = await open();
  const n = await v2.network();
  expect(n.state === 'foreign-network' && n.recorded?.genesis === G1 && n.current?.genesis === G2, `network() = foreign-network, recorded old, current new (got ${n.state})`);
  expect((await v2.environment()).network === 'foreign-network', 'environment().network = foreign-network');
  expect(e.events.some((x: any) => x.kind === 'warning' && x.code === 'foreign-network'), 'a foreign-network warning');
  for (const id of ids) {
    const m = await v2.meta(ADDR_A, id);
    expect(m?.generation === before.get(id)!.gen && m?.stateHash === before.get(id)!.hash, `${id}: generation and H(S) unchanged`);
  }
  const g = await v2.forContract(ADDR_A).get('plain'); expect((g as any)?.note === 'q4-' + r, 'reads still work');
  expect((await v2.meta(ADDR_B, 'gone'))?.stateHash === 'absent' && (await v2.meta(ADDR_B, 'gone'))?.generation === goneBefore?.generation, 'the tombstone stays');
  const ex = await v2.forContract(ADDR_A).exportPrivateStates().catch(() => null);
  const attempts: [string, () => Promise<unknown>][] = [
    ['set', () => v2.forContract(ADDR_A).set('plain', { note: 'overwritten' })],
    ['set new id', () => v2.forContract(ADDR_A).set('fresh', { x: 1 })],
    ['set null', () => v2.forContract(ADDR_A).set('big', null)],
    ['remove', () => v2.forContract(ADDR_A).remove('opaque')],
    ['update', () => v2.update(ADDR_A, 'vote', () => ({ votes: 0n }))],
    ['clear', () => v2.forContract(ADDR_A).clear()],
    ['clearAll', () => v2.clearAll()],
    ['importPrivateStates', () => ex ? v2.forContract(ADDR_A).importPrivateStates(ex, { conflictStrategy: 'overwrite' }) : Promise.reject(new Error('no export'))],
    ['importRecord', () => v2.importRecord({ contractAddress: ADDR_A, privateStateId: 'plain' }, { note: 'imp' }, { v: 2, root: 'r', lineage: 'x.y', generation: 9, ancestry: [], stateHash: 'z', updatedAt: '' } as any, { generation: before.get('plain')!.gen, stateHash: before.get('plain')!.hash }, 'copy')],
    ['setSigningKey', () => v2.setSigningKey(ADDR_B, { tag: 'schnorr', value: '33'.repeat(32) } as any)],
    ['removeSigningKey', () => v2.removeSigningKey(ADDR_B)],
    ['clearSigningKeys', () => v2.clearSigningKeys()],
  ];
  const refusedBy: string[] = [];
  for (const [name, f] of attempts) {
    const res = await f().then(() => 'went through', (x) => x instanceof mod.VaultForeignNetworkError ? 'refused' : 'other:' + (x as Error).message.slice(0, 60));
    if (res !== 'refused') refusedBy.push(`${name} ${res}`);
  }
  expect(refusedBy.length === 0, `every write refused with VaultForeignNetworkError (${refusedBy.join('; ')})`);
  const rowsAfter = await rawRows(e);
  const changed = [...new Set([...rowsBefore.keys(), ...rowsAfter.keys()])].filter((k) => rowsBefore.get(k) !== rowsAfter.get(k));
  expect(changed.length === 0, `not one raw row changed (${changed.length} changed)`);
  // ---- the guard on the new network: the pending entry is foreign, kept
  const g2 = guardOn(v2);
  const rec = await g2.reconcile();
  const outcome = rec.map((x: any) => x.outcome).join(',');
  expect(outcome === 'foreign', `reconcile on the new network -> foreign (got ${outcome || '(nothing)'})`);
  const left = (await g2.pending()).entries.map((x: any) => x.phase).join(',');
  expect(left === 'submitted', `the entry is kept (journal [${left}])`);
  expect(changed.length === 0 && (await rawRows(e)).size === rowsBefore.size, 'reconcile wrote nothing to the store');
  return { broken, detail: `call ${c}; network ${n.state}; refused ${attempts.length - refusedBy.length}/${attempts.length}; rows changed ${changed.length}; reconcile ${outcome}; journal [${left}]` };
}

async function run(mod: VaultMod, label: string) {
  let pass = 0; const fails: string[] = [];
  for (let i = 1; i <= ROUNDS; i++) {
    let res: { broken: string[]; detail: string };
    try { res = await round(mod, i); } catch (x) { res = { broken: ['threw: ' + String((x as Error)?.stack ?? x).split('\n').slice(0, 2).join(' | ')], detail: '' }; }
    if (res.broken.length === 0) pass++; else fails.push(`#${i}: ${res.broken.join('; ').slice(0, 300)}`);
    if (i === 1 || (res.broken.length && label === 'vault') || (label === 'mutant' && i === ROUNDS)) log(`  [${label}] round ${i}: ${res.detail}${res.broken.length ? ' <- ' + res.broken.join('; ').slice(0, 300) : ''}`);
  }
  log(`  [${label}] ${pass}/${ROUNDS} rounds kept every expectation`);
  return { pass, fails };
}

// ---- the mutant: a temporary copy of vault/ (imports re-pointed), the network check in the write path removed
const MUTANT = { file: 'vault.ts', from: 'if (current && header.network && !sameNet(header.network, current))', to: 'if (false)' };
async function mutantModule(): Promise<{ mod: VaultMod; dir: string }> {
  const src = path.join(here, '..', 'vault');
  const dir = path.join(here, `.vault-q4-mutant-${process.pid}`);
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
  process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
  for (const f of readdirSync(src).filter((x) => x.endsWith('.ts'))) {
    let s = readFileSync(path.join(src, f), 'utf8').replaceAll("'../src/", "'../../src/").replaceAll("'../package.json'", "'../../package.json'").replaceAll("'../portable/", "'../../portable/");
    if (f === MUTANT.file) {
      const n = s.split(MUTANT.from).length - 1;
      if (n !== 1) throw new Error(`mutant site found ${n} times (must be exactly once)`);
      s = s.replace(MUTANT.from, MUTANT.to);
    }
    writeFileSync(path.join(dir, f), s);
  }
  return { mod: await import(path.join(dir, 'index.ts')), dir };
}

log(`=== Q4 (CONTRACTS 1.6): genesis changes under a vault with states, a tombstone, a signing key and a pending call; ${ROUNDS} rounds`);
const real = await run(realVault, 'vault');
log(`=== mutant "망 검사 빼기": ${MUTANT.file}: \`${MUTANT.from}\` -> \`${MUTANT.to}\``);
const m = await mutantModule();
const mut = await run(m.mod, 'mutant');
rmSync(m.dir, { recursive: true, force: true });
const okReal = real.pass === ROUNDS; const okMut = mut.pass === 0;
log(`${okReal ? 'PASS' : 'FAIL'} Q4: ${real.pass}/${ROUNDS} (foreign-network, H(S) and generations unchanged, every write refused, 0 rows changed, pending entry foreign and kept)`);
log(`${okMut ? 'PASS' : 'FAIL'} Q4 mutant (network check removed): red in ${ROUNDS - mut.pass}/${ROUNDS} rounds`);
mkdirSync(path.join(here, 'logs'), { recursive: true });
writeFileSync(path.join(here, 'logs', 'vault-q4.txt'), out.join('\n') + '\n');
console.log(okReal && okMut ? 'ok vault q4' : 'FAIL vault q4');
process.exit(okReal && okMut ? 0 : 1);
