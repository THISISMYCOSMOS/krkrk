// N1 (FINDINGS 2026-12-22 H1–H4): vault open() / create() / update({ mustExist }), CONTRACTS 1.3.7. Opening never makes a
// state, creating never writes over one, and a check against the chain runs only when the app gives one. Every check
// runs on the shipped vault and on five mutants (a copy of vault/ with one line changed, as test/vault.q4.ts does);
// each mutant must turn at least one check red.
//   node test/vault.open.ts [--log test/logs/vault-open.txt]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { keyOf } from '../src/index.ts';
import { InvalidArgumentError } from '@midnightntwrk/midnight-js-protocol/errors';
import * as realVault from '../vault/index.ts';
import { PW, ADDR_A, ADDR_B, G2, CrashLevel, fakeChain, rawRows, type Env } from './vault.helpers.ts';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';

type VaultMod = typeof realVault;
const here = path.dirname(new URL(import.meta.url).pathname);
const out: string[] = []; const say = (s: string) => { out.push(s); console.log(s); };
const SECRET = 'n1-secret-do-not-leak';
const key = (addr: string, id: string) => keyOf(addr.toLowerCase(), id, 'acct-1');

function harness(mod: VaultMod) {
  const env = (): Env => ({ db: new CrashLevel(), locks: mod.memoryLocks(), chain: fakeChain(), events: [] });
  const open = (e: Env, extra: Record<string, unknown> = {}) => mod.createVault({ name: 'vt', accountId: 'acct-1', password: () => PW, networkId: 'undeployed', chain: e.chain, locks: e.locks, levelFactory: () => e.db as any, signingKeyDelegate: null, onEvent: (ev) => e.events.push(ev), ...extra });
  const bare = (e: Env) => levelPrivateStateProvider<string, any>({ midnightDbName: 'vt', accountId: 'acct-1', privateStoragePasswordProvider: () => PW, levelFactory: () => e.db as any });
  /** db writes made by fn (CrashLevel counts put / del / batch / clear) */
  const writesOf = async (e: Env, fn: () => Promise<unknown>) => { const w = e.db.writes; try { await fn(); } catch { /* the caller checks the error separately */ } return e.db.writes - w; };
  return { env, open, bare, writesOf };
}
const isErr = (name: string, code: string) => (x: any) => x?.name === name && x?.code === code;
const Missing = isErr('VaultStateMissingError', 'CALL_GUARD_VAULT_STATE_MISSING');
const Exists = isErr('VaultStateExistsError', 'CALL_GUARD_VAULT_STATE_EXISTS');
const Mismatch = isErr('VaultStateMismatchError', 'CALL_GUARD_VAULT_STATE_MISMATCH');
const within = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, bad) => setTimeout(() => bad(new Error(`not done in ${ms} ms (lock held?)`)), ms))]);

const CHECKS: [string, (mod: VaultMod) => Promise<void>][] = [
  ['open: never-written key -> VaultStateMissingError (tombstone false, generation null), 0 db writes, get still null', async (mod) => {
    const h = harness(mod); const e = h.env(); const v = await h.open(e);
    await assert.rejects(v.open(ADDR_A, 'k'), (x: any) => Missing(x) && x.tombstone === false && x.generation === null && x.key === key(ADDR_A, 'k'));
    assert.equal(await h.writesOf(e, () => v.open(ADDR_A, 'k')), 0);
    assert.equal(await v.forContract(ADDR_A).get('k'), null); assert.equal(await v.meta(ADDR_A, 'k'), null);
  }],
  ['open: removed key -> VaultStateMissingError (tombstone true, generation 2), the tombstone kept', async (mod) => {
    const h = harness(mod); const e = h.env(); const v = await h.open(e);
    await v.forContract(ADDR_A).set('k', { n: 1n }); await v.forContract(ADDR_A).remove('k');
    await assert.rejects(v.open(ADDR_A, 'k'), (x: any) => Missing(x) && x.tombstone === true && x.generation === 2);
    assert.equal((await v.meta(ADDR_A, 'k'))?.tombstone, true);
  }],
  ['open: stored key -> the state, generation unchanged, 0 db writes', async (mod) => {
    const h = harness(mod); const e = h.env(); const v = await h.open(e);
    await v.forContract(ADDR_A).set('k', { n: 7n, s: SECRET });
    assert.deepEqual(await v.open(ADDR_A, 'k'), { n: 7n, s: SECRET });
    assert.equal(await h.writesOf(e, () => v.open(ADDR_A, 'k')), 0);
    assert.equal((await v.meta(ADDR_A, 'k'))!.generation, 1);
  }],
  ['open({ check }): true -> the state; false -> VaultStateMismatchError, 0 writes, state unchanged; a throw passes on as is; a non-function -> InvalidArgumentError', async (mod) => {
    const h = harness(mod); const e = h.env(); const v = await h.open(e);
    await v.forContract(ADDR_A).set('k', { owner: 'pk-1', s: SECRET });
    const seen: unknown[] = [];
    assert.deepEqual(await v.open<any>(ADDR_A, 'k', { check: async (s) => { seen.push(s); return s.owner === 'pk-1'; } }), { owner: 'pk-1', s: SECRET });
    assert.deepEqual(seen, [{ owner: 'pk-1', s: SECRET }], 'check gets the stored state');
    await assert.rejects(v.open<any>(ADDR_A, 'k', { check: (s) => s.owner === 'pk-2' }), (x: any) => Mismatch(x) && x.generation === 1);
    assert.equal(await h.writesOf(e, () => v.open<any>(ADDR_A, 'k', { check: () => false })), 0);
    assert.deepEqual(await v.forContract(ADDR_A).get('k'), { owner: 'pk-1', s: SECRET });
    const offline = new Error('indexer offline');
    await assert.rejects(v.open(ADDR_A, 'k', { check: async () => { throw offline; } }), (x) => x === offline);
    await assert.rejects(v.open(ADDR_A, 'k', { check: 'yes' as any }), InvalidArgumentError);
    await assert.rejects(v.open(ADDR_A, 'k', { check: (() => 1) as any }), Mismatch, 'only true passes');
    // no check on a missing key: Missing first, check never called
    let called = 0; await assert.rejects(v.open(ADDR_A, 'none', { check: () => { called++; return true; } }), Missing); assert.equal(called, 0);
  }],
  ['open({ check }): check runs after the key lock is released (it may read the vault, even the same key)', async (mod) => {
    const h = harness(mod); const e = h.env(); const v = await h.open(e);
    await v.forContract(ADDR_A).set('k', { n: 1n });
    const r = await within(v.open<any>(ADDR_A, 'k', { check: async (s) => (await v.forContract(ADDR_A).get('k') as any).n === s.n && (await v.update(ADDR_B, 'x', () => 1)) === 1 }), 3000);
    assert.deepEqual(r, { n: 1n });
  }],
  ['create: never-written key -> stored, generation 1, own lineage, indexed, raw meta settled (V-I1), bare Level reads it (V-I7)', async (mod) => {
    const h = harness(mod); const e = h.env(); const v = await h.open(e);
    assert.deepEqual(await v.create(ADDR_A, 'k', { n: 0n, s: SECRET }), { n: 0n, s: SECRET });
    const m = (await v.meta(ADDR_A, 'k'))!;
    assert.equal(m.generation, 1); assert.ok(m.lineage.startsWith(v.vaultId + '.')); assert.equal(m.root, m.lineage);
    const raw = await h.bare(e).forContract(realVault.META).get('cg~m~' + key(ADDR_A, 'k'));
    assert.ok(raw && !raw.next && !raw.provisional && raw.stateHash === realVault.H({ n: 0n, s: SECRET }));
    assert.ok((await v.list()).entries.some((x) => x.key === key(ADDR_A, 'k')));
    assert.deepEqual(await h.bare(e).forContract(ADDR_A).get('k'), { n: 0n, s: SECRET });
    assert.deepEqual(await v.open(ADDR_A, 'k'), { n: 0n, s: SECRET });
  }],
  ['create: stored key -> VaultStateExistsError (generation), 0 writes, the state unchanged (also for the same value)', async (mod) => {
    const h = harness(mod); const e = h.env(); const v = await h.open(e);
    await v.forContract(ADDR_A).set('k', { n: 5n, s: SECRET });
    await assert.rejects(v.create(ADDR_A, 'k', { n: 0n, s: 'fresh' }), (x: any) => Exists(x) && x.generation === 1);
    assert.equal(await h.writesOf(e, () => v.create(ADDR_A, 'k', { n: 0n, s: 'fresh' })), 0);
    await assert.rejects(v.create(ADDR_A, 'k', { n: 5n, s: SECRET }), Exists);
    assert.deepEqual(await v.forContract(ADDR_A).get('k'), { n: 5n, s: SECRET }); assert.equal((await v.meta(ADDR_A, 'k'))!.generation, 1);
    // a state written outside the vault (no meta yet) is a stored state too
    await h.bare(e).forContract(ADDR_B).set('o', { n: 9n });
    await assert.rejects(v.create(ADDR_B, 'o', { n: 0n }), Exists);
    assert.deepEqual(await v.forContract(ADDR_B).get('o'), { n: 9n });
  }],
  ['create: after remove -> stored, generation 3, the same root; create(null | undefined) -> InvalidArgumentError, 0 writes', async (mod) => {
    const h = harness(mod); const e = h.env(); const v = await h.open(e);
    await v.forContract(ADDR_A).set('k', { n: 1n }); const root = (await v.meta(ADDR_A, 'k'))!.root;
    await v.forContract(ADDR_A).remove('k');
    await v.create(ADDR_A, 'k', { n: 0n });
    const m = (await v.meta(ADDR_A, 'k'))!; assert.equal(m.generation, 3); assert.equal(m.root, root); assert.equal(m.tombstone, undefined);
    await assert.rejects(v.create(ADDR_A, 'j', null), InvalidArgumentError);
    await assert.rejects(v.create(ADDR_A, 'j', undefined), InvalidArgumentError);
    assert.equal(await h.writesOf(e, () => v.create(ADDR_A, 'j', null)), 0);
    assert.equal(await v.meta(ADDR_A, 'j'), null);
  }],
  ['create: two tabs create the same key at once, 20 rounds -> exactly one ok, the other VaultStateExistsError; the winner\'s value, generation 1', async (mod) => {
    for (let i = 0; i < 20; i++) {
      const h = harness(mod); const e = h.env(); const t1 = await h.open(e), t2 = await h.open(e);
      const rs = await Promise.allSettled([t1.create(ADDR_A, 'k', { tab: 1 }), t2.create(ADDR_A, 'k', { tab: 2 })]);
      const ok = rs.filter((r) => r.status === 'fulfilled') as PromiseFulfilledResult<any>[];
      assert.equal(ok.length, 1, `round ${i}: exactly one create`);
      assert.ok(rs.some((r) => r.status === 'rejected' && Exists(r.reason)), `round ${i}: the other is VaultStateExistsError`);
      assert.deepEqual(await t1.open(ADDR_A, 'k'), ok[0].value); assert.equal((await t2.meta(ADDR_A, 'k'))!.generation, 1);
    }
  }],
  ['foreign network (ACCEPTANCE-RC3 #9): open and create -> VaultNetworkError, a plain get still reads, not one raw row changed', async (mod) => {
    const h = harness(mod); const e = h.env(); const v = await h.open(e);
    await v.forContract(ADDR_A).set('k', { n: 1n });
    e.chain.g = G2; const v2 = await h.open(e);
    assert.deepEqual(await v2.forContract(ADDR_A).get('k'), { n: 1n });
    const before = await rawRows(e);
    await assert.rejects(v2.open(ADDR_A, 'k'), mod.VaultNetworkError);
    await assert.rejects(v2.create(ADDR_A, 'new', { n: 0n }), mod.VaultNetworkError);
    const after = await rawRows(e);
    assert.equal([...new Set([...before.keys(), ...after.keys()])].filter((k) => before.get(k) !== after.get(k)).length, 0);
  }],
  ['update({ mustExist: true }): missing -> VaultStateMissingError, fn not called, 0 writes; stored -> updated (+1); no option -> fn(null) as in 0.1', async (mod) => {
    const h = harness(mod); const e = h.env(); const v = await h.open(e);
    let calls = 0;
    await assert.rejects(v.update(ADDR_A, 'k', () => { calls++; return { n: 1n }; }, { mustExist: true }), Missing);
    assert.equal(calls, 0); assert.equal(await h.writesOf(e, () => v.update(ADDR_A, 'k', () => ({ n: 1n }), { mustExist: true })), 0);
    assert.equal(await v.meta(ADDR_A, 'k'), null);
    const seen: unknown[] = [];
    await v.update(ADDR_A, 'k', (c) => { seen.push(c); return { n: 1n }; });
    assert.deepEqual(seen, [null], 'the old open-or-create path is kept');
    await v.update<any>(ADDR_A, 'k', (c) => ({ n: c.n + 1n }), { mustExist: true });
    assert.deepEqual(await v.forContract(ADDR_A).get('k'), { n: 2n }); assert.equal((await v.meta(ADDR_A, 'k'))!.generation, 2);
    await v.forContract(ADDR_A).remove('k');
    await assert.rejects(v.update(ADDR_A, 'k', () => ({ n: 9n }), { mustExist: true }), (x: any) => Missing(x) && x.tombstone === true);
  }],
  ['V-I16: the three errors carry no state (message, fields, JSON); the key is the guard key (0.3)', async (mod) => {
    const h = harness(mod); const e = h.env(); const v = await h.open(e);
    await v.forContract(ADDR_A).set('k', { s: SECRET });
    const errs: any[] = [];
    await v.open(ADDR_A, 'none').catch((x) => errs.push(x));
    await v.create(ADDR_A, 'k', { s: SECRET + '-fresh' }).catch((x) => errs.push(x));
    await v.open(ADDR_A, 'k', { check: () => false }).catch((x) => errs.push(x));
    assert.equal(errs.length, 3);
    for (const x of errs) { const t = `${x.message} ${JSON.stringify(x)} ${String(x.stack)}`; assert.ok(!t.includes(SECRET), `${x.name} carries no state`); }
    assert.deepEqual(errs.map((x) => x.key), [key(ADDR_A, 'none'), key(ADDR_A, 'k'), key(ADDR_A, 'k')]);
  }],
  ['N1 path: the official examples\' `get() ?? fresh` over a vault silently gives a new secret; open() refuses on the same empty device', async (mod) => {
    const h = harness(mod); const e = h.env(); const v = await h.open(e);
    const fresh = { s: 'new-random-secret' };
    const viaGet = (await v.forContract(ADDR_A).get('k')) ?? fresh;   // what the examples pass as initialPrivateState
    assert.equal(viaGet, fresh, 'the old way: no error, a new secret');
    await assert.rejects(v.open(ADDR_A, 'k'), Missing);
    assert.equal(await v.meta(ADDR_A, 'k'), null, 'open wrote nothing');
  }],
  ['create cut before each of its writes: after a restart S ∈ {absent, initial}, meta settled; open gives initial or VaultStateMissingError, a second create gives VaultStateExistsError or stores', async (mod) => {
    const h = harness(mod); const probe = h.env(); const pv = await h.open(probe);
    const n = await h.writesOf(probe, () => pv.create(ADDR_A, 'k', { n: 0n, s: SECRET }));
    assert.ok(n >= 3, `create makes ${n} writes`);
    for (let k = 0; k < n; k++) {
      const e = h.env(); const v = await h.open(e);
      e.db.arm(k);
      await assert.rejects(v.create(ADDR_A, 'k', { n: 0n, s: SECRET }), /crashed/);
      e.db.restart();
      const v2 = await h.open(e);
      const s = await h.bare(e).forContract(ADDR_A).get('k');
      assert.ok(s === null || realVault.H(s) === realVault.H({ n: 0n, s: SECRET }), `cut ${k}: S before or after`);
      const raw = await h.bare(e).forContract(realVault.META).get('cg~m~' + key(ADDR_A, 'k'));
      await v2.meta(ADDR_A, 'k');                                  // settles
      const raw2 = await h.bare(e).forContract(realVault.META).get('cg~m~' + key(ADDR_A, 'k'));
      assert.ok(raw2 === null ? s === null : !raw2.next && raw2.stateHash === realVault.H(s), `cut ${k}: meta settled (was ${raw ? (raw.next ? 'marked' : 'plain') : 'none'})`);
      if (s === null) { await assert.rejects(v2.open(ADDR_A, 'k'), Missing); await v2.create(ADDR_A, 'k', { n: 0n, s: SECRET }); }
      else { assert.deepEqual(await v2.open(ADDR_A, 'k'), { n: 0n, s: SECRET }); await assert.rejects(v2.create(ADDR_A, 'k', { n: 1n }), Exists); }
      assert.equal((await v2.meta(ADDR_A, 'k'))!.generation, 1, `cut ${k}: generation 1 either way`);
    }
  }],
  ['REPORT §2 바: two vaults on one store in one process, each with its own memoryLocks() call: two create() at once x 10 -> one goes in, the other VaultStateExistsError; 2 x 5 update() -> 10', async (mod) => {
    assert.equal(mod.memoryLocks(), mod.memoryLocks(), 'one lock table per process');
    for (let i = 0; i < 10; i++) {
      const e = { db: new CrashLevel(), chain: fakeChain(), events: [] };
      const name = `vt-two-${i}-${Math.random().toString(36).slice(2, 8)}`;
      const mk = () => mod.createVault({ name, accountId: 'acct-1', password: () => PW, networkId: 'undeployed', chain: e.chain, locks: mod.memoryLocks(), levelFactory: () => e.db as any, signingKeyDelegate: null });
      const a = await mk(), b = await mk();
      const rs = await Promise.allSettled([a.create(ADDR_A, 'k', { s: 'a' }), b.create(ADDR_A, 'k', { s: 'b' })]);
      assert.equal(rs.filter((r) => r.status === 'fulfilled').length, 1, `round ${i}: one create goes in`);
      assert.ok(rs.some((r) => r.status === 'rejected' && Exists(r.reason)), `round ${i}: the other is refused`);
      await a.create(ADDR_A, 'n', { n: 0 });
      await Promise.all([a, b].map((v) => (async () => { for (let j = 0; j < 5; j++) await v.update<{ n: number }>(ADDR_A, 'n', (c) => ({ n: c!.n + 1 })); })()));
      assert.equal((await b.open<{ n: number }>(ADDR_A, 'n')).n, 10, `round ${i}: no update lost`);
    }
  }],
];

async function run(mod: VaultMod, label: string) {
  const red: string[] = [];
  for (const [i, [name, fn]] of CHECKS.entries()) {
    try { await fn(mod); if (label === 'vault') say(`PASS #${i + 1} ${name}`); }
    catch (x) { red.push(`#${i + 1}`); if (label === 'vault') say(`FAIL #${i + 1} ${name}: ${String((x as Error)?.stack ?? x).split('\n').slice(0, 3).join(' | ')}`); }
  }
  return red;
}

// ---- mutants: a temporary copy of vault/ (imports re-pointed), one site changed (must occur exactly once)
const MUTANTS = [
  { name: 'open이 없음을 숨김 (null을 돌려줌)', from: 'if (state === null || state === undefined) throw new VaultStateMissingError(slot.key, !!meta?.tombstone, meta?.generation ?? null);\n      if (o?.check', to: 'if (false) throw new Error();\n      if (o?.check' },
  { name: 'create가 있는 상태를 덮어씀', from: 'if (state !== null && state !== undefined) throw new VaultStateExistsError(slot.key, meta?.generation ?? 0);', to: '' },
  { name: 'check 결과를 무시', from: 'if (o?.check && (await o.check(state as PS)) !== true) throw', to: 'if (false) throw' },
  { name: 'update mustExist 무시', from: 'if (o?.mustExist && (state === null || state === undefined)) throw', to: 'if (false) throw' },
  { name: 'memoryLocks()가 부를 때마다 새 잠금 표 (REPORT §2 바)', file: 'locks.ts', from: 'return (g[SHARED] ??= isolatedLocks());', to: 'return isolatedLocks();' },
];
async function mutantModule(m: (typeof MUTANTS)[number], i: number): Promise<{ mod: VaultMod; dir: string }> {
  const src = path.join(here, '..', 'vault');
  const dir = path.join(here, `.vault-open-mutant-${process.pid}-${i}`);
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
  process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
  for (const f of readdirSync(src).filter((x) => x.endsWith('.ts'))) {
    let s = readFileSync(path.join(src, f), 'utf8').replaceAll("'../src/", "'../../src/").replaceAll("'../package.json'", "'../../package.json'").replaceAll("'../portable/", "'../../portable/");
    if (f === ((m as { file?: string }).file ?? 'vault.ts')) {
      const n = s.split(m.from).length - 1;
      if (n !== 1) throw new Error(`mutant "${m.name}": site found ${n} times (must be exactly once)`);
      s = s.replace(m.from, m.to);
    }
    writeFileSync(path.join(dir, f), s);
  }
  return { mod: await import(path.join(dir, 'index.ts')), dir };
}

say(`# vault open / create (N1, CONTRACTS 1.3.7), ${new Date().toISOString()}, node ${process.version}`);
const realRed = await run(realVault, 'vault');
say(`${realRed.length ? 'FAIL' : 'PASS'} shipped vault: ${CHECKS.length - realRed.length}/${CHECKS.length} checks`);
let caught = 0;
for (const [i, m] of MUTANTS.entries()) {
  const { mod, dir } = await mutantModule(m, i);
  const red = await run(mod, 'mutant');
  rmSync(dir, { recursive: true, force: true });
  if (red.length) caught++;
  say(`${red.length ? 'PASS' : 'FAIL'} mutant "${m.name}": red ${red.length}/${CHECKS.length}${red.length ? ` (${red.join(' ')})` : ' — NOT CAUGHT'}`);
}
say(`${caught === MUTANTS.length ? 'PASS' : 'FAIL'} mutants caught ${caught}/${MUTANTS.length}`);
const lg = process.argv.indexOf('--log');
if (lg > 0) { mkdirSync(path.dirname(process.argv[lg + 1]), { recursive: true }); writeFileSync(process.argv[lg + 1], out.join('\n') + '\n'); }
const ok = !realRed.length && caught === MUTANTS.length;
console.log(ok ? 'ok vault open' : 'FAIL vault open');
process.exit(ok ? 0 : 1);
