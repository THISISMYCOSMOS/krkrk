// vault property test (fast-check): random sequences of vault writes from two "tabs", out-of-band writes through the
// bare official provider, clears, export/import round trips and cuts before a random write (process death, then a
// restart). After every step, against a model: V-I1 (raw meta row settled, H(S) = stateHash), V-I2 (generation =
// model: +1 per finished write, +0/+1 per cut write as S shows, +1 per detected outside write), V-I4 (meta rows never
// disappear), V-I5 (index ⊇ meta rows), V-I7 (bare Level reads what the vault reads). N1: open() gives the stored value or
// VaultStateMissingError (never a value, never a write), create() stores only where nothing is stored (else
// VaultStateExistsError and nothing written), against the same model.
//   node test/vault.prop.ts            (FC_RUNS=n to change the number of runs, default 100)
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import * as fc from 'fast-check';
import { keyOf } from '../src/index.ts';
import { H, type Vault } from '../vault/index.ts';
import { ADDR_A, ADDR_B, env, open, bare, metaRow, indexRow, metaRowNames, check, summary, type Env } from './vault.helpers.ts';

const KEYS = [[ADDR_A, 'x'], [ADDR_A, 'y'], [ADDR_B, 'z']] as const;
type Ref = (typeof KEYS)[number];
type Op =
  | { t: 'set'; k: number; tab: number; n: number }
  | { t: 'remove'; k: number; tab: number }
  | { t: 'update'; k: number; tab: number }
  | { t: 'outside'; k: number; n: number | null }
  | { t: 'clear'; c: number }
  | { t: 'roundtrip'; c: number }
  | { t: 'cut'; inner: { t: 'set' | 'remove' | 'update'; k: number; n: number }; at: number }
  | { t: 'open'; k: number; tab: number }
  | { t: 'create'; k: number; tab: number; n: number };

const opArb: fc.Arbitrary<Op> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ t: fc.constant('set' as const), k: fc.nat(2), tab: fc.nat(1), n: fc.nat(5) }) },
  { weight: 2, arbitrary: fc.record({ t: fc.constant('remove' as const), k: fc.nat(2), tab: fc.nat(1) }) },
  { weight: 3, arbitrary: fc.record({ t: fc.constant('update' as const), k: fc.nat(2), tab: fc.nat(1) }) },
  { weight: 2, arbitrary: fc.record({ t: fc.constant('outside' as const), k: fc.nat(2), n: fc.option(fc.nat(5), { nil: null }) }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('clear' as const), c: fc.nat(1) }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('roundtrip' as const), c: fc.nat(1) }) },
  { weight: 3, arbitrary: fc.record({ t: fc.constant('cut' as const), inner: fc.record({ t: fc.constantFrom('set' as const, 'remove' as const, 'update' as const), k: fc.nat(2), n: fc.nat(5) }), at: fc.nat(4) }) },
  { weight: 2, arbitrary: fc.record({ t: fc.constant('open' as const), k: fc.nat(2), tab: fc.nat(1) }) },
  { weight: 2, arbitrary: fc.record({ t: fc.constant('create' as const), k: fc.nat(2), tab: fc.nat(1), n: fc.nat(5) }) },
);

const val = (n: number | null) => (n === null ? null : { n: BigInt(n) });
interface ModelKey { value: unknown; gen: number; vaultSaw: string | null /* H the vault last recorded; null = no meta */ }

async function run(ops: Op[]) {
  const e: Env = env();
  let tabs: Vault[] = [await open(e), await open(e)];
  const model = new Map<number, ModelKey>(KEYS.map((_, i) => [i, { value: null, gen: 0, vaultSaw: null }]));
  let metaRowsSeen = new Set<string>();
  const ref = (i: number): Ref => KEYS[i];
  /** A vault access of key i settles it: an outside change since the vault's last record counts +1 (adoption = gen 1). */
  const touched = (i: number) => {
    const m = model.get(i)!; const h = H(m.value);
    if (m.vaultSaw === null) { if (m.value !== null) { m.gen = 1; m.vaultSaw = h; } return; }
    if (h !== m.vaultSaw) { m.gen += 1; m.vaultSaw = h; }
  };
  const wrote = (i: number, v: unknown) => { touched(i); const m = model.get(i)!; m.value = v; m.gen += 1; m.vaultSaw = H(v); };
  const current = (i: number) => model.get(i)!.value as any;

  for (const op of ops) {
    if (op.t === 'set') { await tabs[op.tab].forContract(ref(op.k)[0]).set(ref(op.k)[1], val(op.n)); wrote(op.k, val(op.n)); }
    else if (op.t === 'remove') { await tabs[op.tab].forContract(ref(op.k)[0]).remove(ref(op.k)[1]); wrote(op.k, null); }
    else if (op.t === 'update') {
      touched(op.k); const next = { n: (current(op.k)?.n ?? 0n) + 1n };
      await tabs[op.tab].update(ref(op.k)[0], ref(op.k)[1], (c: any) => ({ n: (c?.n ?? 0n) + 1n }));
      const m = model.get(op.k)!; m.value = next; m.gen += 1; m.vaultSaw = H(next);
    } else if (op.t === 'open') {
      const [a, id] = ref(op.k); touched(op.k); seen.opens++;
      const r = await tabs[op.tab].open(a, id).then((x) => ({ x }), (err) => ({ err }));
      if (current(op.k) === null) assert.ok('err' in r && (r.err as any)?.code === 'CALL_GUARD_VAULT_STATE_MISSING', `N1: open of an empty key ${op.k} -> VaultStateMissingError`);
      else assert.ok('x' in r && H(r.x) === H(current(op.k)), `N1: open of key ${op.k} -> the stored value`);
    } else if (op.t === 'create') {
      const [a, id] = ref(op.k); seen.creates++;
      const r = await tabs[op.tab].create(a, id, val(op.n)).then(() => null, (err) => err);
      if (current(op.k) === null) { assert.equal(r, null, `N1: create on an empty key ${op.k} stores`); wrote(op.k, val(op.n)); }
      else { assert.equal((r as any)?.code, 'CALL_GUARD_VAULT_STATE_EXISTS', `N1: create over a stored key ${op.k} -> VaultStateExistsError`); touched(op.k); seen.createsRefused++; }
    } else if (op.t === 'outside') {
      const [a, id] = ref(op.k); seen.outside++;
      if (op.n === null) await bare(e).forContract(a).remove(id); else await bare(e).forContract(a).set(id, val(op.n));
      model.get(op.k)!.value = val(op.n);
    } else if (op.t === 'clear') {
      const addr = op.c ? ADDR_B : ADDR_A; seen.clears++;
      const idx = await indexRow(e);
      await tabs[0].forContract(addr).clear();
      for (const [i, [a]] of KEYS.entries()) {
        if (a !== addr) continue;
        const inIndex = idx?.keys.some((x: any) => x.key === keyOf(a, KEYS[i][1], 'acct-1'));
        touched(i); const m = model.get(i)!;
        if (inIndex && m.vaultSaw !== null) { m.gen += 1; m.vaultSaw = H(null); }
        m.value = null;
      }
    } else if (op.t === 'roundtrip') {
      const addr = op.c ? ADDR_B : ADDR_A;
      for (const [i, [a]] of KEYS.entries()) if (a === addr) { await tabs[1].meta(a, KEYS[i][1]); touched(i); }
      let ex; try { ex = await tabs[1].forContract(addr).exportPrivateStates(); } catch { continue; } // nothing to export
      await tabs[0].forContract(addr).importPrivateStates(ex, { conflictStrategy: 'overwrite' });   // same values: +0
      seen.roundtrips++;
    } else {
      const { inner } = op; const [a, id] = ref(inner.k);
      touched(inner.k);
      const before = current(inner.k);
      const after = inner.t === 'set' ? val(inner.n) : inner.t === 'remove' ? null : { n: (before?.n ?? 0n) + 1n };
      e.db.arm(op.at);
      const p = inner.t === 'set' ? tabs[0].forContract(a).set(id, after) : inner.t === 'remove' ? tabs[0].forContract(a).remove(id) : tabs[0].update(a, id, (c: any) => ({ n: (c?.n ?? 0n) + 1n }));
      let crashed = false; try { await p; } catch (x) { if (!/crashed/.test(String(x))) throw x; crashed = true; }
      e.db.restart(); seen[crashed ? 'cutsThatCut' : 'cutsCompleted']++;
      if (!crashed) { const m = model.get(inner.k)!; m.value = after; m.gen += 1; m.vaultSaw = H(after); }
      else {
        tabs = [await open(e), await open(e)];               // restart: both tabs come back
        const s = await bare(e).forContract(a).get(id);
        const m = model.get(inner.k)!;
        if (H(after) === H(before)) {                       // same value: the cut write may or may not have counted
          assert.equal(H(s), H(before), 'a cut same-value write leaves S as it was');
          const vm = await tabs[0].meta(a, id); const g0 = m.gen;
          assert.ok(vm === null ? g0 === 0 : vm.generation === g0 || vm.generation === g0 + 1, 'V-I2: a cut write counts +0 or +1');
          m.gen = vm?.generation ?? 0; m.vaultSaw = vm ? vm.stateHash : null;
        } else if (H(s) === H(after)) { m.value = after; m.gen += 1; m.vaultSaw = H(after); }
        else assert.equal(H(s), H(before), 'a cut write leaves S before or after');
      }
    }
    // ---- invariants after the step
    for (const [i, [a, id]] of KEYS.entries()) {
      const vm = await tabs[i % 2].meta(a, id); touched(i);
      const mk = model.get(i)!;
      const raw = await metaRow(e, keyOf(a, id, 'acct-1'));
      const s = await bare(e).forContract(a).get(id);
      assert.equal(H(s), H(mk.value), `V-I7/model: key ${i} value`);
      assert.deepEqual(await tabs[(i + 1) % 2].forContract(a).get(id), s, `V-I7: vault get = bare Level get, key ${i}`);
      if (mk.vaultSaw === null) { assert.equal(vm, null, `key ${i}: no meta`); continue; }
      assert.ok(vm && raw && !raw.next && !raw.provisional, `V-I1: key ${i} settled`);
      assert.equal(raw.stateHash, H(s), `V-I1: key ${i} H(S) = stateHash`);
      assert.equal(vm!.generation, mk.gen, `V-I2: key ${i} generation (op ${JSON.stringify(op, (_k, x) => (typeof x === 'bigint' ? String(x) : x))})`);
    }
    const names = new Set((await metaRowNames(e)).filter((x) => x.startsWith('cg~m~')));
    for (const n of metaRowsSeen) assert.ok(names.has(n), 'V-I4: a meta row never disappears');
    metaRowsSeen = names;
    const idx = await indexRow(e);
    for (const n of names) assert.ok(idx.keys.some((x: any) => 'cg~m~' + x.key === n), 'V-I5: index covers every meta row');
  }
}

const runs = Number(process.env.FC_RUNS ?? 100);
let steps = 0; const seen = { cutsThatCut: 0, cutsCompleted: 0, outside: 0, clears: 0, roundtrips: 0, opens: 0, creates: 0, createsRefused: 0 };
await check(`property: ${runs} random runs of up to 12 steps (2 tabs, outside writes, clears, export/import round trips, cuts before a random write, N1 open / create) keep V-I1, V-I2, V-I4, V-I5, V-I7 and open / create against the model`, async () => {
  await fc.assert(fc.asyncProperty(fc.array(opArb, { minLength: 1, maxLength: 12 }), async (ops) => { steps += ops.length; await run(ops); }), { numRuns: runs, seed: Number(process.env.FC_SEED ?? 20261220) });
  console.log(`  ${steps} steps checked: ${JSON.stringify(seen)}`);
});
summary('vault property');
