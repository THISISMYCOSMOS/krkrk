// vault Node unit tests (CONTRACTS v3 section 1, invariants V-I1–V-I18 in section 8), official Level 6.0.0 over
// memory-level (test/vault.helpers.ts). Browser end criteria V1–V4 are in test/vault.browser.ts.
//   node test/vault.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { MemoryJournalStore, createCallGuard, keyOf, stateHash } from '../src/index.ts';
import { deriveKey, unseal, decode } from '../src/seal.ts';
import { InvalidArgumentError } from '@midnightntwrk/midnight-js-protocol/errors';
import { META, H, VaultConfigError, VaultNetworkError, VaultRaceError, VaultSigningKeysOffError, VaultOfflineError, VaultStaleDecisionError, type Vault, type KeyMeta } from '../vault/index.ts';
import { further, relation } from '../portable/relation.ts';
import { stepOf } from '../portable/format.ts';
import { PW, ADDR_A, ADDR_B, G1, G2, env, open, bare, metaRow, indexRow, rawRows, metaRowNames, orderedLocks, check, summary, CrashLevel, fakeChain, type Env } from './vault.helpers.ts';
import { createVault, memoryLocks } from '../vault/index.ts';
import { isolatedLocks } from '../vault/locks.ts';

const key = (addr: string, id: string, scope = 'acct-1') => keyOf(addr.toLowerCase(), id, scope);
const SK1 = { tag: 'schnorr', value: '11'.repeat(32) } as any;
const SK2 = { tag: 'schnorr', value: '22'.repeat(32) } as any;

/** V-I1 for one key, checked on the RAW meta row after a settling access: no next, not provisional, H(S) = stateHash. */
async function consistent(e: Env, v: Vault, addr: string, id: string) {
  const m = await v.meta(addr, id);
  const raw = await metaRow(e, key(addr, id));
  const s = await bare(e).forContract(addr).get(id);
  if (!m) { assert.equal(raw, null, 'no meta -> no row'); assert.equal(s, null, 'no meta -> no state'); return null; }
  assert.ok(raw && !raw.next && !raw.provisional, 'raw meta row has no next mark');
  assert.equal(raw.stateHash, H(s), 'H(S) = M.stateHash');
  const idx = await indexRow(e);
  assert.ok(idx.keys.some((x: any) => x.key === key(addr, id)), 'V-I5: key with meta is indexed');
  return m;
}
/** V-I5 over every meta row in the db. */
async function indexCovers(e: Env) {
  const names = await metaRowNames(e); const idx = await indexRow(e);
  for (const n of names.filter((x) => x.startsWith('cg~m~'))) assert.ok(idx.keys.some((x: any) => 'cg~m~' + x.key === n), `V-I5: ${n.slice(0, 20)} indexed`);
}

// ---------- V1 pin: Level 6.0.0 accepts the META address
await check('V1 pin: official Level 6.0.0 accepts META (32 zero bytes) as a contract address; vault rows live there', async () => {
  const e = env(); await open(e);
  const b = bare(e);
  await b.forContract(META).set('probe', { x: 1 });
  assert.deepEqual(await b.forContract(META).get('probe'), { x: 1 });
  const names = await metaRowNames(e);
  assert.ok(names.includes('cg~canary') && names.includes('cg~vault'), 'canary and header at META');
});

// ---------- V-I1 / V-I2 / V-I4 / V-I5 / V-I11: a cut before every write of every write path
type Op = { name: string; pre: (v: Vault) => Promise<void>; run: (v: Vault) => Promise<unknown>; id: string; before: unknown; after: unknown };
const ops: Op[] = [
  { name: 'first set (no meta yet)', pre: async () => {}, run: (v) => v.forContract(ADDR_A).set('k', { n: 1n }), id: 'k', before: null, after: { n: 1n } },
  { name: 'overwrite set', pre: async (v) => { await v.forContract(ADDR_A).set('k', { n: 1n }); }, run: (v) => v.forContract(ADDR_A).set('k', { n: 2n }), id: 'k', before: { n: 1n }, after: { n: 2n } },
  { name: 'update()', pre: async (v) => { await v.forContract(ADDR_A).set('k', { n: 1n }); }, run: (v) => v.update(ADDR_A, 'k', (c: any) => ({ n: c.n + 1n })), id: 'k', before: { n: 1n }, after: { n: 2n } },
  { name: 'remove', pre: async (v) => { await v.forContract(ADDR_A).set('k', { n: 1n }); }, run: (v) => v.forContract(ADDR_A).remove('k'), id: 'k', before: { n: 1n }, after: null },
  { name: 'set(null) = remove', pre: async (v) => { await v.forContract(ADDR_A).set('k', { n: 1n }); }, run: (v) => v.forContract(ADDR_A).set('k', null), id: 'k', before: { n: 1n }, after: null },
  { name: 'same value again', pre: async (v) => { await v.forContract(ADDR_A).set('k', { n: 1n }); }, run: (v) => v.forContract(ADDR_A).set('k', { n: 1n }), id: 'k', before: { n: 1n }, after: { n: 1n } },
  { name: 'opaque value (undefined inside)', pre: async (v) => { await v.forContract(ADDR_A).set('k', { n: 1n }); }, run: (v) => v.forContract(ADDR_A).set('k', { x: undefined }), id: 'k', before: { n: 1n }, after: { x: undefined } },
  { name: 'clear() (two keys)', pre: async (v) => { await v.forContract(ADDR_A).set('k', { n: 1n }); await v.forContract(ADDR_A).set('j', { n: 9n }); }, run: (v) => v.forContract(ADDR_A).clear(), id: 'k', before: { n: 1n }, after: null },
  { name: 'create() on a new key (N1)', pre: async () => {}, run: (v) => v.create(ADDR_A, 'k', { n: 1n }), id: 'k', before: null, after: { n: 1n } },
  { name: 'create() after remove (N1)', pre: async (v) => { await v.forContract(ADDR_A).set('k', { n: 1n }); await v.forContract(ADDR_A).remove('k'); }, run: (v) => v.create(ADDR_A, 'k', { n: 2n }), id: 'k', before: null, after: { n: 2n } },
  { name: 'update({ mustExist }) (N1)', pre: async (v) => { await v.forContract(ADDR_A).set('k', { n: 1n }); }, run: (v) => v.update(ADDR_A, 'k', (c: any) => ({ n: c.n + 1n }), { mustExist: true }), id: 'k', before: { n: 1n }, after: { n: 2n } },
  { name: 'importRecord copy onto a key', pre: async (v) => { await v.forContract(ADDR_A).set('k', { n: 1n }); }, run: async (v) => { const m = (await v.meta(ADDR_A, 'k'))!; await v.importRecord({ contractAddress: ADDR_A, privateStateId: 'k' }, { n: 5n }, { v: 2, root: m.root, lineage: 'other.l1', generation: 7, ancestry: [], stateHash: H({ n: 5n }) }, { generation: m.generation, stateHash: m.stateHash }, 'copy'); }, id: 'k', before: { n: 1n }, after: { n: 5n } },
];
for (const op of ops) {
  // how many writes does the op make?
  const probe = env(); const pv = await open(probe); await op.pre(pv);
  const w0 = probe.db.writes; await op.run(pv); const n = probe.db.writes - w0;
  const g0 = (await pv.meta(ADDR_A, op.id))?.generation ?? 0;
  await check(`V-I1/V-I2/V-I4/V-I5/V-I11 cut before each of the ${n} writes of "${op.name}": settled meta, H(S) = stateHash, S ∈ {before, after}, generation +0 iff S = before (+1 iff after), no outside-write warning`, async () => {
    for (let k = 0; k < n; k++) {
      const e = env(); const v = await open(e); await op.pre(v);
      const namesBefore = (await metaRowNames(e)).filter((x) => x.startsWith('cg~m~'));
      const gBefore = (await v.meta(ADDR_A, op.id))?.generation ?? 0;
      e.db.arm(k);
      await assert.rejects(op.run(v), /crashed/, `cut ${k} must interrupt`);
      e.db.restart();
      const v2 = await open(e);
      const m = await consistent(e, v2, ADDR_A, op.id);
      const s = await bare(e).forContract(ADDR_A).get(op.id);
      const isBefore = H(s) === H(op.before) && (H(s) !== 'opaque' || op.before instanceof Map);
      const isAfter = H(s) === H(op.after);
      assert.ok(isBefore || isAfter, `cut ${k}: S is the value before or after`);
      const g = m?.generation ?? 0;
      const gAfter = op.name.startsWith('importRecord copy') ? 7 : gBefore + 1;   // copy takes the backup point's generation
      if (H(op.before) !== H(op.after)) assert.equal(g, isAfter ? gAfter : gBefore, `cut ${k}: generation`);
      else assert.ok(g === gBefore || g === gBefore + 1, `cut ${k}: same value -> +0 or +1`);
      assert.ok(!e.events.some((x) => x.code === 'outside-write'), `cut ${k}: an interrupted vault write is not an outside write`);
      const namesAfter = (await metaRowNames(e)).filter((x) => x.startsWith('cg~m~'));
      for (const nm of namesBefore) assert.ok(namesAfter.includes(nm), `cut ${k}: V-I4 meta row ${nm.slice(0, 16)} kept`);
      await indexCovers(e);
      if (op.name.startsWith('clear')) await consistent(e, v2, ADDR_A, 'j');
    }
    assert.ok(g0 >= 1);
  });
}

// ---------- V-I2 exact counts
await check('V-I2: 10 completed writes = +10, a same-value write = +1, remove = +1, outside writes = +1 per detection, generation never goes down', async () => {
  const e = env(); const v = await open(e); const A = v.forContract(ADDR_A);
  for (let i = 1; i <= 10; i++) await A.set('k', { n: BigInt(i) });
  assert.equal((await v.meta(ADDR_A, 'k'))!.generation, 10);
  await A.set('k', { n: 10n }); assert.equal((await v.meta(ADDR_A, 'k'))!.generation, 11);
  await A.remove('k'); const m = (await v.meta(ADDR_A, 'k'))!; assert.equal(m.generation, 12); assert.equal(m.tombstone, true); assert.equal(m.stateHash, 'absent');
  await bare(e).forContract(ADDR_A).set('k', { n: 77n }); await bare(e).forContract(ADDR_A).set('k', { n: 78n }); // two outside writes, one detection
  assert.deepEqual(await A.get('k'), { n: 78n });
  const m2 = (await v.meta(ADDR_A, 'k'))!; assert.equal(m2.generation, 13); assert.equal(m2.outsideWrites, 1); assert.equal(m2.tombstone, undefined);
  assert.equal(e.events.filter((x) => x.code === 'outside-write').length, 1);
  await bare(e).forContract(ADDR_A).remove('k');                                          // outside delete: detected, nothing re-created
  assert.equal(await A.get('k'), null); const m3 = (await v.meta(ADDR_A, 'k'))!; assert.equal(m3.generation, 14); assert.equal(m3.stateHash, 'absent'); assert.equal(m3.outsideWrites, 2);
});

// ---------- V-I3 lineage
await check('V-I3: a copied foreign point is split on the next local write (own lineage, ancestry keeps it, root kept); an outside write on a foreign lineage splits too; rollback starts a new own lineage with device+backup ancestry', async () => {
  const e = env(); const v = await open(e);
  await v.importRecord({ contractAddress: ADDR_A, privateStateId: 'k' }, { n: 1n }, { v: 2, root: 'R.root', lineage: 'other.L', generation: 4, ancestry: [{ lineage: 'other.L0', generation: 2 }], stateHash: H({ n: 1n }) }, null, 'copy');
  let m = (await v.meta(ADDR_A, 'k'))!;
  assert.equal(m.lineage, 'other.L'); assert.equal(m.generation, 4); assert.equal(m.root, 'R.root');
  await v.forContract(ADDR_A).set('k', { n: 2n });
  m = (await v.meta(ADDR_A, 'k'))!;
  assert.ok(m.lineage.startsWith(v.vaultId + '.')); assert.equal(m.generation, 5); assert.equal(m.root, 'R.root');
  assert.match(m.ancestry[0].to!, /^[0-9a-f]{22} [0-9a-f-]{36}$/, 'by a step of its own (V-I23)');
  assert.deepEqual(m.ancestry.slice(0, 2), [{ lineage: 'other.L', generation: 4, to: m.ancestry[0].to }, { lineage: 'other.L0', generation: 2 }]);
  // outside write on a foreign lineage
  await v.importRecord({ contractAddress: ADDR_A, privateStateId: 'j' }, { n: 1n }, { v: 2, root: 'R2', lineage: 'other.M', generation: 9, ancestry: [], stateHash: H({ n: 1n }) }, null, 'copy');
  await bare(e).forContract(ADDR_A).set('j', { n: 3n });
  const mj = (await v.meta(ADDR_A, 'j'))!;
  assert.ok(mj.lineage.startsWith(v.vaultId + '.')); assert.equal(mj.generation, 10); assert.deepEqual(mj.ancestry[0], { lineage: 'other.M', generation: 9 }); assert.equal(mj.outsideWrites, 1);
  // rollback
  const d = (await v.meta(ADDR_A, 'k'))!;
  await v.importRecord({ contractAddress: ADDR_A, privateStateId: 'k' }, { n: 1n }, { v: 2, root: 'R.root', lineage: 'other.L', generation: 4, ancestry: [{ lineage: 'other.L0', generation: 2 }], stateHash: H({ n: 1n }) }, { generation: d.generation, stateHash: d.stateHash }, 'rollback');
  const r = (await v.meta(ADDR_A, 'k'))!;
  assert.ok(r.lineage.startsWith(v.vaultId + '.') && r.lineage !== d.lineage); assert.equal(r.generation, d.generation + 1); assert.equal(r.root, 'R.root');
  assert.deepEqual(r.ancestry.slice(0, 3), [{ lineage: d.lineage, generation: d.generation }, { lineage: 'other.L', generation: 4 }, { lineage: 'other.L0', generation: 2 }]);
  assert.deepEqual(await v.forContract(ADDR_A).get('k'), { n: 1n });
  // ancestry is capped at 16 (a copied point with 20 ancestors, then a local write splits it)
  const long = Array.from({ length: 20 }, (_, i) => ({ lineage: `o.${i}`, generation: 20 - i }));
  await v.importRecord({ contractAddress: ADDR_A, privateStateId: 'q' }, { n: 1n }, { v: 2, root: 'R3', lineage: 'o.top', generation: 21, ancestry: long, stateHash: H({ n: 1n }) }, null, 'copy');
  assert.equal((await v.meta(ADDR_A, 'q'))!.ancestry.length, 16, 'copy keeps at most 16');
  await v.forContract(ADDR_A).set('q', { n: 2n });
  const mq = (await v.meta(ADDR_A, 'q'))!; assert.equal(mq.ancestry.length, 16); assert.deepEqual(mq.ancestry[0], { lineage: 'o.top', generation: 21, to: mq.ancestry[0].to });
});

// ---------- V-I4 tombstones persist
await check('V-I4: remove / clear / clearAll / rebaseNetwork keep every meta row (tombstones); only a provisional row may vanish', async () => {
  const e = env(); const v = await open(e);
  await v.forContract(ADDR_A).set('a', { n: 1n }); await v.forContract(ADDR_A).set('b', { n: 2n }); await v.forContract(ADDR_B).set('c', { n: 3n });
  const count = async () => (await metaRowNames(e)).filter((x) => x.startsWith('cg~m~')).length;
  assert.equal(await count(), 3);
  await v.forContract(ADDR_A).remove('a'); assert.equal(await count(), 3);
  await v.forContract(ADDR_A).clear(); assert.equal(await count(), 3);
  await v.forContract(ADDR_A).set('a', { n: 4n });
  await v.clearAll(); assert.equal(await count(), 3);
  for (const [a, id] of [[ADDR_A, 'a'], [ADDR_A, 'b'], [ADDR_B, 'c']] as const) { const m = (await v.meta(a, id))!; assert.equal(m.tombstone, true); assert.equal(await v.forContract(a).get(id), null); }
  assert.equal((await v.meta(ADDR_A, 'a'))!.generation, 5); // set, remove, clear (already absent: still a finished removal, +1), set, clearAll
  const names = await metaRowNames(e); for (const r of ['cg~canary', 'cg~vault', 'cg~index']) assert.ok(names.includes(r), `${r} survives clearAll (Level clearAll never called, V-I6)`);
});

// ---------- V-I6 META isolation
await check('V-I6: forContract(META) and setSigningKey(META) refused (InvalidArgumentError); app export holds no cg~ row; clearAll keeps META rows', async () => {
  const e = env(); const v = await open(e, { signingKeys: 'include', signingKeyDelegate: undefined });
  assert.throws(() => v.forContract(META), InvalidArgumentError);
  assert.throws(() => v.forContract('c1'), InvalidArgumentError);
  await assert.rejects(v.setSigningKey(META as any, SK1), InvalidArgumentError);
  await v.forContract(ADDR_A).set('x', { n: 1n }); await v.forContract(ADDR_A).set('y', { n: 2n });
  const ex = await v.forContract(ADDR_A).exportPrivateStates();
  const e2 = env(); const b2 = bare(e2);
  const r = await b2.forContract(ADDR_B).importPrivateStates(ex);
  assert.equal(r.imported, 2, 'exactly the two app states, no vault row');
  assert.equal(await b2.forContract(ADDR_B).get('cg~canary'), null); assert.equal(await b2.forContract(ADDR_B).get('cg~index'), null);
  assert.deepEqual(await b2.forContract(ADDR_B).get('x'), { n: 1n });
});

// ---------- V-I7 Level compatibility
await check('V-I7: the bare official provider (same name/account/password) reads every app state the vault wrote; the vault adopts what the bare provider wrote (1.2.2)', async () => {
  const e = env(); const v = await open(e);
  const vals: [string, string, unknown][] = [[ADDR_A, 'a', { n: 1n, b: new Uint8Array([1, 2]) }], [ADDR_A, 'b', 'text'], [ADDR_B, 'c', new Map([['k', 1n]])]];
  for (const [a, id, val] of vals) await v.forContract(a).set(id, val);
  const b = bare(e);
  for (const [a, id, val] of vals) assert.deepEqual(await b.forContract(a).get(id), val);
  await b.forContract(ADDR_B).set('pre', { old: true });                  // state written without the vault
  const m = (await v.meta(ADDR_B, 'pre'))!;
  assert.equal(m.generation, 1); assert.equal(m.stateHash, H({ old: true })); assert.equal(m.outsideWrites, undefined);
  assert.ok((await v.list()).entries.some((x) => x.privateStateId === 'pre'));
});

// ---------- V-I8 no refusal by value
await check(`V-I8: undefined inside a value, in every kind of holder, is stored and counted ('opaque'); get gives them back; environment lists them; Level's own refusal writes nothing`, async () => {
  const e = env(); const v = await open(e); const A = v.forContract(ADDR_A);
  const vals: unknown[] = [new Map([[1n, undefined]]), new Set([undefined, 2]), [new Date(5), undefined], [Buffer.from('ab'), undefined], { a: undefined, b: 1 }];
  for (const [i, val] of vals.entries()) { await A.set('o' + i, val); assert.deepEqual(await A.get('o' + i), val); const m = (await v.meta(ADDR_A, 'o' + i))!; assert.equal(m.stateHash, 'opaque'); assert.equal(m.generation, 1); }
  await A.set('o0', new Map([[2n, undefined]])); assert.equal((await v.meta(ADDR_A, 'o0'))!.generation, 2);
  assert.equal((await v.environment()).opaqueKeys.length, vals.length);
  class Thing { x = 1; }
  await A.set('t', { n: 1n });
  await assert.rejects(A.set('t', new Thing()), (err: any) => /Serializ/.test(err.name), 'Level refuses a class instance');
  const raw = await metaRow(e, key(ADDR_A, 't')); assert.equal(raw.next, undefined); assert.equal(raw.generation, 1); assert.deepEqual(await A.get('t'), { n: 1n });
  // V-I24: an outside write from one opaque value to another is seen, in every kind; the same value again is not one, nor is one counted twice
  const others: unknown[] = [new Map([[3n, undefined]]), new Set([undefined, 3]), [new Date(6), undefined], [Buffer.from('ac'), undefined], { a: undefined, b: 2 }];
  for (const [i, val] of others.entries()) {
    const n = (await v.meta(ADDR_A, 'o' + i))!.generation; await bare(e).forContract(ADDR_A).set('o' + i, await A.get('o' + i)); assert.equal((await v.meta(ADDR_A, 'o' + i))!.generation, n);
    await bare(e).forContract(ADDR_A).set('o' + i, val); for (let k = 0; k < 2; k++) { const m = (await v.meta(ADDR_A, 'o' + i))!; assert.equal(m.outsideWrites, 1, String(i)); assert.equal(m.generation, n + 1); }
  }
  // a row without it: the first look takes the value as it is, and the next change is seen
  const row = await metaRow(e, key(ADDR_A, 'o1')); delete row.opaqueHash; await bare(e).forContract(META).set('cg~m~' + key(ADDR_A, 'o1'), row); assert.equal((await v.meta(ADDR_A, 'o1'))!.outsideWrites, 1); await bare(e).forContract(ADDR_A).set('o1', new Set([9, undefined])); assert.equal((await v.meta(ADDR_A, 'o1'))!.outsideWrites, 2);
});

await check('V-I21: a store that was only opened belongs to no network: looked into, asked, joined with nothing; the first thing kept, or the first request, gives it one', async () => {
  for (const use of ['create', 'set', 'record', 'checkNetwork', 'signing key', 'importRecord'] as const) {
    const e = env(); e.chain.g = G2; const v = await open(e, { signingKeys: 'include', signingKeyDelegate: undefined }), H0 = () => bare(e).forContract(META).get('cg~vault') as Promise<any>;
    await assert.rejects(v.open(ADDR_A, 'k')); await v.forContract(ADDR_A).get('k'); await v.getSigningKey(ADDR_A as any); await v.record('note'); await v.list(); assert.equal((await v.network()).state, 'same'); assert.equal((await v.network()).recorded, undefined); assert.equal((await H0()).networkId, undefined);
    e.chain.g = G1; const w = await open(e, { signingKeys: 'include', signingKeyDelegate: undefined }); assert.equal((await w.network()).state, 'same', 'the other network after all');
    await ({ create: () => w.create(ADDR_A, 'k', { n: 1n }), set: () => w.forContract(ADDR_A).set('k', { n: 1n }), record: () => w.record('note', () => 1), checkNetwork: () => w.checkNetwork(), 'signing key': () => w.setSigningKey(ADDR_A as any, SK1),
      importRecord: () => w.importRecord({ contractAddress: ADDR_A, privateStateId: 'k' }, { n: 1n }, { v: 2, root: 'r', lineage: 'o.l', generation: 1, ancestry: [], stateHash: H({ n: 1n }) }, null, 'copy') })[use]();
    assert.equal((await H0()).network.genesis, G1, use); e.chain.g = G2; assert.equal((await (await open(e, { signingKeys: 'include', signingKeyDelegate: undefined })).network()).state, 'foreign-network', use);
  }
  // two pages on two networks at once: one of them has it, and the other one's write is refused
  const e = env(), a = await open(e); e.chain.g = G2; const b = await open(e), rs = await Promise.allSettled([a.create(ADDR_A, 'a', 1), b.create(ADDR_A, 'b', 2)]); void rs; const f = env(), c = await open(f), d = await open({ ...f, chain: fakeChain(G2) }), two = await Promise.allSettled([c.create(ADDR_A, 'a', 1), d.create(ADDR_A, 'b', 2)]); assert.deepEqual(two.map((x) => x.status).sort(), ['fulfilled', 'rejected']);
});

await check('V-I22: the password typed in the other Unicode form opens the store, reads, writes and changes it; another password does not', async () => {
  const typed = 'Vault-비밀번호é-9Q!x'; for (const [made, then] of [['NFC', 'NFD'], ['NFD', 'NFC']] as const) {
    const e = env(), o = (p: string) => open(e, { password: () => p, signingKeys: 'include', signingKeyDelegate: undefined }), v = await o(typed.normalize(made)); await v.create(ADDR_A, 'k', { n: 1n }); await v.setSigningKey(ADDR_A as any, SK1);
    const w = await o(typed.normalize(then)); assert.deepEqual(await w.open(ADDR_A, 'k'), { n: 1n }); assert.deepEqual(await w.getSigningKey(ADDR_A as any), SK1); await w.forContract(ADDR_A).set('k', { n: 2n }); assert.deepEqual(await (await o(typed.normalize(made))).open(ADDR_A, 'k'), { n: 2n }, 'one store, one form');
    const n = (await rawRows(e)).size; await assert.rejects(o(typed + 'x')); assert.equal((await rawRows(e)).size, n);
    const NEW = 'Another-Pass-2026!x'; let cur = typed.normalize(then); const x = await open(e, { password: () => cur, signingKeys: 'include', signingKeyDelegate: undefined }); await x.changePassword(() => typed.normalize(then), () => NEW, { onlyStore: true }); await x.changeSigningKeysPassword(() => typed.normalize(then), () => NEW, { onlyStore: true }); cur = NEW; assert.deepEqual(await x.open(ADDR_A, 'k'), { n: 2n }); assert.deepEqual(await (await o(NEW)).getSigningKey(ADDR_A as any), SK1);
  }
});

await check('I447: a device that went back to a point of the other side stands there: what it does then is its own, and where it does nothing, it has nothing', async () => {
  const k = { contractAddress: ADDR_A, privateStateId: 'k' }, [a, b] = [await open(env()), await open(env())], at = async (x: Vault) => (await x.meta(ADDR_A, 'k'))! as any, does = (x: Vault, n: bigint, id: string) => (x as any).update(ADDR_A, 'k', () => ({ n }), { by: stepOf(H({ n }), id) }), put = async (x: Vault, n: bigint, m: any, mode: 'copy' | 'rollback') => { const d = await x.meta(ADDR_A, 'k'); await x.importRecord(k, { n }, m, d && { generation: d.generation, stateHash: d.stateHash }, mode); };
  await a.create(ADDR_A, 'k', { n: 0n }); const first = await at(a); await put(b, 0n, first, 'copy'); await does(a, 1n, 'q1'); await does(b, 1n, 'q1'); await does(a, 2n, 'q2'); // (both saved q1)
  await put(b, 0n, first, 'rollback'); assert.equal((await at(b)).generation, 3); assert.equal(further(await at(b), await at(a)), 'newer', 'it has nothing'); await does(b, 1n, 'q9'); assert.equal(further(await at(b), await at(a)), null, 'q9 is its own, although q1 came to the same value'); assert.equal(further(await at(a), await at(b)), null);
  const [c, d] = [await open(env()), await open(env())]; await put(c, 0n, first, 'copy'); await does(c, 5n, 'q5'); await put(d, 0n, first, 'copy'); for (const n of [6n, 7n, 8n, 9n]) await does(d, n, `q${n}`); const far = await at(d); await put(c, 9n, far, 'rollback'); assert.equal((await at(c)).generation, 6, 'its numbers go on after both'); await does(d, 10n, 'q10'); assert.equal(further(await at(c), await at(d)), 'newer'); await does(c, 11n, 'q11'); assert.equal(further(await at(c), await at(d)), null, 'q11 is its own');
});

await check('V-I23: a store that was copied whole: what the app wrote in the two is told apart, whichever is further; one that only went on is newer or older', async () => {
  const e = env(), v = await open(e); await v.create(ADDR_A, 'k', { n: 1n }); const base = (await v.meta(ADDR_A, 'k'))!; const rows = await rawRows(e), f = env(); for (const [k, x] of rows) await f.db.put(k, x);
  const w = await open(f), step = (x: Vault, n: bigint) => x.forContract(ADDR_A).set('k', { n }), at = async (x: Vault) => (await x.meta(ADDR_A, 'k'))! as any; assert.equal(w.vaultId, v.vaultId); await step(v, 2n); const a2 = await at(v); await step(w, 3n); const b2 = await at(w);
  assert.equal(relation(base as any, a2), 'newer'); assert.equal(relation(a2, base as any), 'older'); assert.equal(relation(a2, b2), 'diverged');
  await step(v, 5n); const a3 = await at(v); assert.equal(relation(b2, a3), 'diverged'); assert.equal(relation(a3, b2), 'diverged'); assert.equal(relation(a2, a3), 'newer'); assert.equal(relation(a3, a2), 'older');
  const old = (m: any) => { const { by: _b, past: _p, ...o } = m; return o; }; assert.equal(relation(old(b2), a3), 'newer', 'one without steps says nothing'); for (let i = 0; i < 17; i++) await step(v, BigInt(10 + i)); assert.equal(relation(b2, await at(v)), 'newer', 'more than 16 steps on');
});

// ---------- V-I20 what no backup can hold is refused where it is written
await check('V-I20: create, update, the app\'s set and an import refuse a value no backup can hold, with nothing written; after a landing it is stored and said', async () => {
  const e = env(), seen: any[] = [], v = await open(e, { onEvent: (x: any) => seen.push(x) }), app = v.forApp(), c = app.forContract(ADDR_A);
  const bad: [string, unknown][] = [['Map', { m: new Map([[1n, undefined]]) }], ['Set', new Set([undefined])], ['undefined', { a: undefined }]];
  await v.create(ADDR_A, 'k', { n: 1n }); await c.get('k');
  const before = await rawRows(e);
  for (const [n, val] of bad) for (const [how, f] of [
    ['create', () => v.create(ADDR_A, 'new', val)], ['update', () => v.update(ADDR_A, 'k', () => val)], ['app create', () => app.create(ADDR_A, 'new', val)], ['app update', () => app.update(ADDR_A, 'k', () => val)], ['app set', () => c.set('k', val)],
    ['importRecord', () => v.importRecord({ contractAddress: ADDR_A, privateStateId: 'z' }, val, { v: 2, root: 'r', lineage: 'o.l', generation: 1, ancestry: [], stateHash: 'opaque' }, null, 'copy')],
  ] as [string, () => Promise<unknown>][]) await assert.rejects(f(), (x: any) => x.name === 'JournalValueError' && /private state/.test(x.message), `${how} of ${n}`);
  const after = await rawRows(e); assert.deepEqual([...after.keys()].sort(), [...before.keys()].sort(), 'no row'); for (const [k, val] of before) assert.equal(after.get(k), val);
  assert.deepEqual(seen, []); assert.deepEqual(await c.get('k'), { n: 1n });
  // midnight-js stores what a landed call led to with set(): refusing it would leave the device behind its contract
  await v.forContract(ADDR_A).set('k', bad[0]![1]); assert.deepEqual(await c.get('k'), bad[0]![1]); assert.deepEqual(seen.map((x) => x.code), ['not-carried']); assert.match(seen[0].detail, /undefined/);
  await v.update(ADDR_A, 'k', (s) => s); assert.equal(seen.length, 1, 'what is there may stay'); await v.update(ADDR_A, 'k', () => ({ n: 2n }));
  const sent = v.forApp({ landed: () => true }).forContract(ADDR_A); await sent.get('k'); await sent.set('k', bad[1]![1]); assert.deepEqual(await sent.get('k'), bad[1]![1]); assert.equal(seen.length, 2);
});

// ---------- V-I9 never deletes
await check('V-I9: foreign network refuses every write (nothing written, nothing deleted, reads and settling still work); a wrong password stops at open and deletes nothing', async () => {
  const e = env(); const v = await open(e); const A = v.forContract(ADDR_A);
  await A.set('k', { n: 1n }); await A.set('j', { n: 2n });
  await v.forContract(ADDR_A).set('pre', 0); await bare(e).forContract(ADDR_A).set('pre', 1); // to be settled later
  e.chain.g = G2;
  const v2 = await open(e);
  assert.equal((await v2.network()).state, 'foreign-network');
  const before = await rawRows(e);
  const writes: [string, () => Promise<unknown>][] = [
    ['set', () => v2.forContract(ADDR_A).set('k', { n: 9n })], ['remove', () => v2.forContract(ADDR_A).remove('k')], ['update', () => v2.update(ADDR_A, 'k', () => ({ n: 9n }))],
    ['clear', () => v2.forContract(ADDR_A).clear()], ['clearAll', () => v2.clearAll()], ['importRecord', () => v2.importRecord({ contractAddress: ADDR_A, privateStateId: 'z' }, { n: 1n }, { v: 2, root: 'r', lineage: 'o.l', generation: 1, ancestry: [], stateHash: H({ n: 1n }) }, null, 'copy')],
  ];
  for (const [n, w] of writes) await assert.rejects(w(), VaultNetworkError, n);
  const after = await rawRows(e);
  assert.deepEqual([...after.keys()].sort(), [...before.keys()].sort(), 'no row added or deleted');
  for (const [k, val] of before) assert.equal(after.get(k), val, 'no row changed');
  assert.deepEqual(await v2.forContract(ADDR_A).get('k'), { n: 1n });
  assert.equal(await v2.forContract(ADDR_A).get('pre'), 1); assert.equal((await v2.meta(ADDR_A, 'pre'))!.outsideWrites, 1, 'settling (meta only) still runs');
  assert.ok(e.events.some((x) => x.code === 'foreign-network'));
  // wrong password: refused at open, store intact
  await assert.rejects(open(e, { password: () => 'Other-Pass!word-77' }));
  e.chain.g = 'ab'.repeat(32);
  const v3 = await open(e); assert.deepEqual(await v3.forContract(ADDR_A).get('j'), { n: 2n });
});

// ---------- V-I10 / V-I11 / V-I12 importRecord
await check('V-I10: importRecord writes only when (generation, H(S)) = expect; otherwise VaultRaceError and not one row changes', async () => {
  const e = env(); const v = await open(e); await v.forContract(ADDR_A).set('k', { n: 1n });
  const m = (await v.meta(ADDR_A, 'k'))!; const pt = { v: 2 as const, root: m.root, lineage: 'o.x', generation: 3, ancestry: [], stateHash: H({ n: 5n }) };
  const before = await rawRows(e);
  for (const bad of [null, { generation: m.generation + 1, stateHash: m.stateHash }, { generation: m.generation, stateHash: H({ n: 2n }) }]) {
    await assert.rejects(v.importRecord({ contractAddress: ADDR_A, privateStateId: 'k' }, { n: 5n }, pt, bad, 'copy'), VaultRaceError);
  }
  const after = await rawRows(e); assert.equal(after.size, before.size); for (const [k, val] of before) assert.equal(after.get(k), val);
  await v.importRecord({ contractAddress: ADDR_A, privateStateId: 'k' }, { n: 5n }, pt, { generation: m.generation, stateHash: m.stateHash }, 'copy');
  assert.deepEqual(await v.forContract(ADDR_A).get('k'), { n: 5n });
});
await check('V-I11: meta() settles first: an interrupted write is resolved, a pre-vault state is adopted, so expect=null (fresh) cannot overwrite it', async () => {
  const e = env(); const v = await open(e);
  await bare(e).forContract(ADDR_A).set('pre', { mine: 1n });
  const m = await v.meta(ADDR_A, 'pre'); assert.ok(m); assert.equal(m!.generation, 1);
  await assert.rejects(v.importRecord({ contractAddress: ADDR_A, privateStateId: 'pre' }, { theirs: 1n }, { v: 2, root: 'r', lineage: 'o.l', generation: 1, ancestry: [], stateHash: H({ theirs: 1n }) }, null, 'copy'), VaultRaceError);
  assert.deepEqual(await v.forContract(ADDR_A).get('pre'), { mine: 1n });
});
await check('V-I12: one importRecord changes only that key: its state row, its meta row and the index', async () => {
  const e = env(); const v = await open(e);
  await v.forContract(ADDR_A).set('a', { n: 1n }); await v.forContract(ADDR_B).set('b', { n: 2n }); await v.forContract(ADDR_A).set('c', { n: 3n });
  const before = await rawRows(e);
  await v.importRecord({ contractAddress: ADDR_B, privateStateId: 'new' }, { n: 9n }, { v: 2, root: 'r', lineage: 'o.l', generation: 2, ancestry: [], stateHash: H({ n: 9n }) }, null, 'copy');
  const after = await rawRows(e);
  const changed = [...new Set([...before.keys(), ...after.keys()])].filter((k) => before.get(k) !== after.get(k));
  const allowed = (k: string) => k.endsWith(`${ADDR_B}:new`) || k.endsWith(`cg~m~${key(ADDR_B, 'new')}`) || k.endsWith(':cg~index') || k.endsWith(':cg~w') /* I371 */;
  assert.ok(changed.length >= 2 && changed.every(allowed), `changed rows: ${changed.map((k) => k.slice(-30)).join(', ')}`);
});

// ---------- archive / rebaseNetwork: V-I13, V-I14, V-I15, V-I16
async function openArchive(file: string, password: string) {
  const outer = JSON.parse(file); const k = await deriveKey(password, outer.salt);
  return { outer, inner: decode<any>(await unseal(k, outer.box)) };
}
const BACKUP_PW = 'Backup-Pass!word-8Zq';
await check('V-I13/V-I14: archive() = one network (the recorded one) and one scope; official exports inside; journal entries carried by portable\'s entryFault (submitting/submitted of archived keys, this scope and network, one per key); outer file has exactly four fields', async () => {
  const e = env(); const v = await open(e);
  await v.forContract(ADDR_A).set('a', { n: 1n }); await v.forContract(ADDR_A).set('gone', { n: 0n }); await v.forContract(ADDR_A).remove('gone'); await v.forContract(ADDR_B).set('m', new Map([[1, undefined]]));
  e.chain.g = G2; const v2 = await open(e); assert.equal((await v2.network()).state, 'foreign-network');
  const mk = (k: string, phase: string, extra: any = {}) => ({ key: k, id: 'id-' + phase, contractAddress: ADDR_A, privateStateId: 'a', circuitId: 'c', phase, owner: { pid: 1, host: 'h', run: 'r' }, scope: 'acct-1', network: 'ab'.repeat(32), prevHash: H({ n: 1n }), nextPrivateState: { n: 2n }, nextHash: stateHash({ n: 2n }), txIds: ['aa'], ttl: '2027-01-01T00:00:00.000Z', createdAt: '', updatedAt: '', ...extra });
  const { network: _nn, ...noNetwork } = mk(key(ADDR_A, 'a'), 'submitting');
  const journal: any[] = [
    noNetwork,                                                        // no network: the import would refuse the file (before: carried)
    mk(key(ADDR_A, 'a'), 'submitting', { network: 'ef'.repeat(32) }), // another network
    mk(key(ADDR_A, 'a'), 'submitting', { nextHash: '00'.repeat(32) }), // nextHash not of its next state
    mk(key(ADDR_A, 'a'), 'submitted'),                                // the one carried
    mk(key(ADDR_A, 'a'), 'submitting'),                               // a second entry for the same key
    mk(key(ADDR_A, 'a'), 'built'), mk(key(ADDR_B, 'm'), 'submitted'), mk(key(ADDR_A, 'a'), 'submitting', { scope: 'other' })];
  const file = await v2.archive({ password: BACKUP_PW, journal });
  const { outer, inner } = await openArchive(file, BACKUP_PW);
  assert.deepEqual(Object.keys(outer).sort(), ['box', 'format', 'salt', 'v']); assert.equal(outer.format, 'call-guard-backup'); assert.equal(outer.v, 2);
  assert.equal(inner.v, 2); assert.equal(inner.kind, 'archive'); assert.deepEqual(inner.network, { networkId: 'undeployed', genesis: 'ab'.repeat(32) }, 'the recorded (old) network');
  assert.equal(inner.source.scope, 'acct-1'); assert.equal(inner.source.vaultId, v.vaultId);
  assert.equal(inner.journal.length, 1); assert.equal(inner.journal[0].phase, 'submitted');
  const cA = inner.contracts.find((c: any) => c.contractAddress === ADDR_A);
  assert.equal(cA.points.length, 2); assert.ok(cA.points.some((p: any) => p.privateStateId === 'gone' && p.tombstone === true));
  assert.equal(inner.contracts.some((c: any) => c.contractAddress === ADDR_B), false, `'opaque' key not archived`);
  assert.ok(e.events.some((x) => x.code === 'archive-skipped' && /opaque/.test(x.detail)));
  assert.ok(e.events.some((x) => x.code === 'archive-skipped' && /7 journal entries not carried/.test(x.detail)), 'the dropped entries are counted in a warning');
  const e3 = env(); const b3 = bare(e3);                         // the official export inside restores with the backup password
  assert.equal((await b3.forContract(ADDR_A).importPrivateStates(cA.export, { password: BACKUP_PW })).imported, 1);
  assert.deepEqual(await b3.forContract(ADDR_A).get('a'), { n: 1n });
  assert.equal(String(inner.anchor.height), '42');
});
await check('I894: rebaseNetwork cut between any two of its writes: the same archive finishes it, and a value written since is still refused', async () => {
  for (let at = 0, done = false; !done; at++) {
    const e = env(); let v = await open(e); await v.create(ADDR_A, 'a', { n: 1n }); await v.create(ADDR_B, 'b', { n: 2n }); e.chain.g = G2; v = await open(e); await v.archive({ password: BACKUP_PW });
    const db = e.db as any, put = db._put.bind(db), batch = db._batch.bind(db); let n = 0; const step = () => { if (n++ >= at) throw new Error('page closed'); }; db._put = async (...a: any[]) => { step(); return put(...a); }; db._batch = async (...a: any[]) => { step(); return batch(...a); };
    const seen = async () => { const x = await v.network(); return { network: x.current!, archivedBackupId: x.archived!.backupId }; }, was = await seen(); done = await v.rebaseNetwork(was).then(() => true, () => false); db._put = put; db._batch = batch;
    if (!done) { v = await open(e); if ((await v.network()).state !== 'same') await v.rebaseNetwork(await seen()); }
    assert.equal((await v.network()).state, 'same', `cut at write ${at}`); assert.equal(await v.forContract(ADDR_A).get('a'), null); await v.create(ADDR_A, 'a', { n: 3n }); if (done) assert.ok(at >= 3);
  }
});
await check('V-I15/V-I14: rebaseNetwork runs only on the seen network + recorded archive id + unchanged digest; offline / stale -> nothing changed; then tombstones and records the new network', async () => {
  const e = env(); const v = await open(e); await v.forContract(ADDR_A).set('a', { n: 1n });
  e.chain.g = G2; const v2 = await open(e);
  await v2.archive({ password: BACKUP_PW });
  const net = await v2.network(); assert.equal(net.state, 'foreign-network');
  const seen = { network: net.current!, archivedBackupId: net.archived!.backupId };
  const snap = async () => [...(await rawRows(e)).entries()].sort().join('|');
  const s0 = await snap();
  await assert.rejects(v2.rebaseNetwork({ ...seen, archivedBackupId: 'other' }), VaultStaleDecisionError);
  await assert.rejects(v2.rebaseNetwork({ ...seen, network: { networkId: 'undeployed', genesis: 'ef'.repeat(32) } }), VaultStaleDecisionError);
  await assert.rejects(v2.rebaseNetwork({ ...seen, network: net.recorded! }), VaultStaleDecisionError);
  e.chain.offline = true; await assert.rejects(v2.rebaseNetwork(seen), VaultOfflineError); e.chain.offline = false;
  assert.equal(await snap(), s0, 'nothing changed by refused decisions');
  await bare(e).forContract(ADDR_A).set('a', { n: 5n });                           // a change after the archive
  await assert.rejects(v2.rebaseNetwork(seen), VaultStaleDecisionError);
  assert.deepEqual(await v2.forContract(ADDR_A).get('a'), { n: 5n }, 'still there');
  await v2.archive({ password: BACKUP_PW });
  const net2 = await v2.network();
  await v2.rebaseNetwork({ network: net2.current!, archivedBackupId: net2.archived!.backupId });
  assert.equal((await v2.network()).state, 'same'); assert.equal(await v2.forContract(ADDR_A).get('a'), null);
  assert.equal((await v2.meta(ADDR_A, 'a'))!.tombstone, true);
  await v2.forContract(ADDR_A).set('a', { n: 1n });                                // writable on the new network
});
await check('V-I16: no state plaintext or password in events, error messages, lock names or the archive file (inner payload: official exports only, still encrypted)', async () => {
  const MARK = 'CGVAULTMARK-' + Math.random().toString(36).slice(2);
  const ol = orderedLocks(); const e = { ...env(), locks: ol.locks }; const v = await open(e);
  await v.forContract(ADDR_A).set('k', { note: MARK }); await bare(e).forContract(ADDR_A).set('k', { note: MARK + '2' }); await v.forContract(ADDR_A).get('k');
  const msgs: string[] = [];
  const grab = async (p: Promise<unknown>) => { try { await p; } catch (x) { msgs.push(String((x as Error).message), JSON.stringify(x)); } };
  await grab(v.importRecord({ contractAddress: ADDR_A, privateStateId: 'k' }, { note: MARK }, { v: 2, root: 'r', lineage: 'l', generation: 1, ancestry: [], stateHash: H({ note: MARK }) }, null, 'copy'));
  await grab(open(e, { password: () => 'Other-Pass!word-77' }));
  await grab(v.archive({ password: 'short' }));
  const file = await v.archive({ password: BACKUP_PW });
  const { inner } = await openArchive(file, BACKUP_PW);
  e.chain.g = G2; const v2 = await open(e); await grab(v2.forContract(ADDR_A).set('k', { note: MARK }));
  const hay = [JSON.stringify(e.events), ...msgs, [...ol.names].join(' '), file, JSON.stringify(inner, (_k, x) => (typeof x === 'bigint' ? String(x) : x))].join('\n');
  assert.ok(msgs.length >= 4, 'errors collected');
  assert.ok(!hay.includes(MARK), 'marker absent'); assert.ok(!hay.includes(PW), 'store password absent'); assert.ok(!hay.includes(BACKUP_PW), 'backup password absent');
});

// ---------- V-I17 lock order with the guard
await check('V-I17: guard call lock -> guard key -> all -> <key> -> index, never reversed, with callTx, update, clear, list, export/import and archive running at once; the vault never takes a guard lock', async () => {
  const ol = orderedLocks(); const e = { ...env(), locks: ol.locks }; const v = await open(e);
  await v.forContract(ADDR_A).set('vote', { votes: 0n });
  const landed = new Set<string>(); let n = 0;
  const sdk = {
    createUnprovenCallTx: async (p: any, o: any) => { const cur: any = await p.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId); return { private: { nextPrivateState: { votes: cur.votes + 1n }, unprovenTx: { id: (++n).toString(16).padStart(64, '0'), ttl: Date.now() + 600_000 } } }; },
    submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx),
    inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
  };
  const chain = { genesis: async () => 'ab'.repeat(32), observe: async (ids: string[]) => ({ time: new Date(), network: 'ab'.repeat(32), found: ids.some((i) => landed.has(i)) ? { txId: ids[0], status: 'SucceedEntirely' as const, blockHeight: 1 } : null }) };
  const liveness = { me: () => ({ pid: process.pid, host: 'test', run: 'r' }), alive: () => false, withLock: (k: string, fn: () => Promise<any>) => ol.locks.request(`call-guard:${k}`, {}, fn) };
  const guard = createCallGuard({ privateStateProvider: v, midnightProvider: { submitTx: async (f: any) => { landed.add(f.id); return f.id; } } }, { journal: new MemoryJournalStore(), chain, sdk, liveness, scope: 'acct-1', pollMs: 5 } as any);
  await Promise.all([
    guard.callTx({ contractAddress: ADDR_A, privateStateId: 'vote', circuitId: 'vote', args: [] }),
    v.update(ADDR_B, 'u', (c: any) => (c ?? 0) + 1), v.forContract(ADDR_B).clear(), v.list(), v.forContract(ADDR_A).exportPrivateStates(),
    v.archive({ password: BACKUP_PW }), v.adopt([{ contractAddress: ADDR_A, privateStateId: 'vote' }]),
  ]);
  const ex = await v.forContract(ADDR_A).exportPrivateStates(); await v.forContract(ADDR_A).importPrivateStates(ex, { conflictStrategy: 'overwrite' });
  assert.deepEqual(await v.forContract(ADDR_A).get('vote'), { votes: 1n });
  assert.ok(ol.count() > 20); assert.ok([...ol.names].some((x) => x.startsWith('call-guard:')), 'guard locks seen');
  assert.deepEqual(ol.violations, []);
});

// ---------- V-I18 nothing indexer-shaped stored, no device clock in decisions
await check('V-I18: no indexer id / cursor / startIndex in any vault row; outcomes identical under a device clock 30 years off', async () => {
  const run = async (shift: number) => {
    const RealDate = Date;
    class Shifted extends RealDate { constructor(...a: any[]) { if (a.length) super(...(a as [])); else super(RealDate.now() + shift); } static now() { return RealDate.now() + shift; } }
    (globalThis as any).Date = Shifted;
    try {
      const e = env(); const v = await open(e); const A = v.forContract(ADDR_A);
      await A.set('k', { n: 1n }); await A.set('k', { n: 2n }); await bare(e).forContract(ADDR_A).set('k', { n: 3n }); await A.get('k'); await A.remove('k'); await v.update(ADDR_A, 'j', () => ({ n: 1n }));
      e.db.arm(2); await A.set('j', { n: 2n }).catch(() => {}); e.db.restart();
      const v2 = await open(e);
      const strip = (m: KeyMeta | null) => m && { generation: m.generation, stateHash: m.stateHash, tombstone: m.tombstone, outsideWrites: m.outsideWrites, ancestry: m.ancestry.length };
      const out = [strip(await v2.meta(ADDR_A, 'k')), strip(await v2.meta(ADDR_A, 'j')), (await v2.network()).state];
      const b = bare(e); const rows: string[] = [];
      for (const n of await metaRowNames(e)) rows.push(JSON.stringify(await b.forContract(META).get(n), (_k, x) => (typeof x === 'bigint' ? String(x) : x)));
      return { out, rows: rows.join('\n') };
    } finally { (globalThis as any).Date = RealDate; }
  };
  const a = await run(0); const b = await run(30 * 365 * 86_400_000);
  assert.deepEqual(a.out, b.out);
  for (const r of [a.rows, b.rows]) assert.ok(!/startIndex|cursor|"offset"|identifier/i.test(r), 'no indexer position stored');
});

// ---------- I371: what a tab knows of the values, and another tab that writes them
await check('I371 known(): what held() read stands until somebody writes it, in this tab or another one, at any moment of that write; more writes than are noted, and a store begun anew, end it for all', async () => {
  const e = env(), KEYS = { signingKeys: 'include' as const }, a = await open(e, KEYS), b = await open(e, KEYS), v = (n: number) => ({ n }), at = async (x: Vault, id: string) => ((await x.known())(ADDR_A, id)?.state as any)?.n;
  for (const id of ['x', 'y']) await a.forContract(ADDR_A).set(id, v(1)); await a.setSigningKey(ADDR_A as any, SK1);
  assert.equal(await at(a, 'x'), undefined, 'what was written is read once'); await a.held(); await b.held(); assert.deepEqual([await at(a, 'x'), await at(a, 'y'), (await a.known())(ADDR_A)?.state], [1, 1, SK1]);
  await b.forContract(ADDR_A).set('x', v(2)); assert.deepEqual([await at(a, 'x'), await at(a, 'y')], [undefined, 1]); const h = (await a.held()).find((r) => r.key === key(ADDR_A, 'x'))!; assert.equal(h.hash, H(v(2))); assert.equal(await at(a, 'x'), 2);
  await b.setSigningKey(ADDR_A as any, SK2); assert.equal((await a.known())(ADDR_A), null); await b.forContract(ADDR_A).remove('y'); assert.equal(await at(a, 'y'), undefined); assert.equal((await a.list()).entries.length, 2);
  const s = (await a.known())(ADDR_A, 'x')!.state as any; s.n = 9; assert.equal(await at(a, 'x'), 2, 'a copy is given');
  for (let i = 0; i < 70; i++) await b.forContract(ADDR_B).set(`z${i}`, v(i)); await b.forContract(ADDR_A).set('x', v(3)); for (let i = 0; i < 70; i++) await b.forContract(ADDR_B).set(`z${i}`, v(i + 1)); assert.equal(await at(a, 'x'), undefined, 'the note of x was pushed out');
  // a tab that dies at any of its writes: what is stored then is what the other one says, or it says nothing
  for (let i = 0; i < 6; i++) { const e2 = env(), p = await open(e2), q = await open(e2); await p.forContract(ADDR_A).set('x', v(1)); await p.held(); e2.db.arm(i); await q.forContract(ADDR_A).set('x', v(2)).catch(() => {}); e2.db.restart(); const n = await at(p, 'x'), is = (await bare(e2).forContract(ADDR_A).get('x') as any).n; assert.ok(n === undefined || n === is, `cut at write ${i}: ${n} instead of ${is}`); }
  // the same for an official import, of states and of signing keys: its values are written by the store itself, and the vault counts them after
  for (const what of ['states', 'keys'] as const) for (let i = 0; i < 9; i++) {
    const src = env(), s = await open(src, KEYS), e2 = env(), p = await open(e2, KEYS), q = await open(e2, KEYS), K1 = 'a1'.repeat(32), K2 = 'b2'.repeat(32), over = { conflictStrategy: 'overwrite' } as const, id = what === 'states' ? 'x' : undefined;
    if (id) { await s.forContract(ADDR_A).set(id, v(2)); await p.forContract(ADDR_A).set(id, v(1)); } else { await s.setSigningKey(ADDR_A as any, K2 as any); await p.setSigningKey(ADDR_A as any, K1 as any); } await p.held(); await p.held(); if (!i) assert.ok((await p.known())(ADDR_A, id), what);
    const file = id ? await s.forContract(ADDR_A).exportPrivateStates() : await s.exportSigningKeys(); e2.db.arm(i); await (id ? q.forContract(ADDR_A).importPrivateStates(file as any, over) : q.importSigningKeys(file as any, over)).catch(() => {}); e2.db.restart();
    const n = (await p.known())(ADDR_A, id), is = id ? await bare(e2).forContract(ADDR_A).get(id) : await bare(e2).getSigningKey(ADDR_A as any); assert.ok(n === null || JSON.stringify(n.state) === JSON.stringify(is), `an import of ${what} cut at write ${i}: ${JSON.stringify(n?.state)} instead of ${JSON.stringify(is)}`); }
  // what known() hands out is the caller's own; a count that is not whole is begun anew
  { const e2 = env(), p = await open(e2); await p.forContract(ADDR_A).set('x', v(1)); const [h] = await p.held(), k = (await p.known())(ADDR_A, 'x')!; k.meta.stateHash = 'ff'; (k.state as any).n = 9; assert.deepEqual(await p.held(), [h]); assert.equal(await at(p, 'x'), 1);
    await bare(e2).forContract(META).set('cg~w', { id: 'x', n: 3 }); assert.deepEqual(await p.held(), [h]); assert.equal((await p.list()).entries.length, 1); }
  // both at once, many times: held() that began before, in or after a write never leaves an older value that is taken for the one of now
  for (let i = 0; i < 40; i++) { const w = b.forContract(ADDR_A).set('x', v(100 + i)); for (let k = 0; k < i % 7; k++) await Promise.resolve(); await Promise.all([w, a.held(), a.list()]); const n = await at(a, 'x'); assert.ok(n === undefined || n === 100 + i, `${n} instead of ${100 + i}`); }
});

// ---------- update() and two tabs (Node analog of V2 / PROBE L4)
await check('update(): fn throwing writes nothing; two vault instances x 50 update() at once -> 100 applied, generation +100; control: bare Level read-then-write loses updates', async () => {
  const e = env(); const t1 = await open(e); const t2 = await open(e);
  await t1.forContract(ADDR_A).set('c', { n: 0n });
  const g0 = (await t1.meta(ADDR_A, 'c'))!.generation; const rows0 = await rawRows(e);
  await assert.rejects(t1.update(ADDR_A, 'c', () => { throw new Error('app says no'); }), /app says no/);
  const rows1 = await rawRows(e); for (const [k, val] of rows0) assert.equal(rows1.get(k), val);
  const bumpN = (v: Vault) => (async () => { for (let i = 0; i < 50; i++) await v.update(ADDR_A, 'c', (s: any) => ({ n: s.n + 1n })); })();
  await Promise.all([bumpN(t1), bumpN(t2)]);
  assert.deepEqual(await t2.forContract(ADDR_A).get('c'), { n: 100n }); assert.equal((await t1.meta(ADDR_A, 'c'))!.generation, g0 + 100);
  const b1 = bare(e), b2 = bare(e); await b1.forContract(ADDR_B).set('c', { n: 0n });
  const raw = (b: ReturnType<typeof bare>) => (async () => { for (let i = 0; i < 50; i++) { const s = await b.forContract(ADDR_B).get('c'); await b.forContract(ADDR_B).set('c', { n: s.n + 1n }); } })();
  await Promise.all([raw(b1), raw(b2)]);
  const lost = 100n - (await b1.forContract(ADDR_B).get('c')).n;
  console.log(`  control (bare Level, no lock): ${lost} of 100 updates lost`);
  assert.ok(lost > 0n, 'the control loses updates');
});

// ---------- official export / import delegated, before/after hash comparison
await check('exportPrivateStates / importPrivateStates: official format both ways; after import, changed keys +1 (no warning), unchanged +0, new ids are listed at once (I750)', async () => {
  const e = env(); const v = await open(e); const A = v.forContract(ADDR_A);
  await A.set('x', { n: 1n }); await A.set('y', { n: 2n });
  const ex = await A.exportPrivateStates(); assert.deepEqual(Object.keys(ex).sort(), ['encryptedPayload', 'format', 'salt']);
  const e2 = env(); const b2 = bare(e2); await b2.forContract(ADDR_A).importPrivateStates(ex); await b2.forContract(ADDR_A).set('x', { n: 7n }); await b2.forContract(ADDR_A).set('z', { n: 3n });
  const ex2 = await b2.forContract(ADDR_A).exportPrivateStates();
  const gx = (await v.meta(ADDR_A, 'x'))!.generation, gy = (await v.meta(ADDR_A, 'y'))!.generation;
  await assert.rejects(A.importPrivateStates(ex2), (err: any) => err.name === 'ImportConflictError', 'official default strategy');
  assert.equal((await v.meta(ADDR_A, 'x'))!.generation, gx);
  const r = await A.importPrivateStates(ex2, { conflictStrategy: 'overwrite' });
  assert.deepEqual(r, { imported: 1, skipped: 0, overwritten: 2 });
  assert.equal((await v.meta(ADDR_A, 'x'))!.generation, gx + 1); assert.equal((await v.meta(ADDR_A, 'y'))!.generation, gy);
  assert.ok(!e.events.some((x) => x.code === 'outside-write'));
  assert.equal((await v.list()).entries.some((x) => x.privateStateId === 'z'), true, 'I750: a backup made now has it');
  assert.deepEqual(await A.get('z'), { n: 3n }); assert.equal((await v.meta(ADDR_A, 'z'))!.generation, 1);
});

// ---------- signing keys
await check(`signing keys 'off': delegate undefined -> VaultConfigError at create; null -> get null / set refused; a delegate gets every call`, async () => {
  const e = env();
  await assert.rejects(open(e, { signingKeyDelegate: undefined }), VaultConfigError);
  const v = await open(e, { signingKeyDelegate: null });
  assert.equal(await v.getSigningKey(ADDR_A as any), null); await assert.rejects(v.setSigningKey(ADDR_A as any, SK1), VaultSigningKeysOffError);
  const calls: string[] = []; const d: any = new Proxy({}, { get: (_t, p) => async () => { calls.push(String(p)); return null; } });
  const v2 = await open(env(), { signingKeyDelegate: d });
  await v2.setSigningKey(ADDR_A as any, SK1); await v2.getSigningKey(ADDR_A as any); await v2.removeSigningKey(ADDR_A as any); await v2.clearSigningKeys(); await v2.exportSigningKeys(); await v2.importSigningKeys({} as any);
  assert.deepEqual(calls, ['setSigningKey', 'getSigningKey', 'removeSigningKey', 'clearSigningKeys', 'exportSigningKeys', 'importSigningKeys']);
});
await check(`signing keys 'include': Level store + cg~s~ meta (generations), canary fixes the signing-key salt at open, export/import delegated with re-hash, clear tombstones`, async () => {
  const e = env(); const v = await open(e, { signingKeys: 'include', signingKeyDelegate: undefined });
  const saltRows = [...(await rawRows(e)).keys()].filter((k) => k.includes('__midnight_encryption_metadata__'));
  assert.equal(saltRows.length, 2, 'both sub-stores have their salt metadata right after open');
  await v.setSigningKey(ADDR_A as any, SK1); await v.setSigningKey(ADDR_B as any, SK2); await v.setSigningKey(ADDR_A as any, SK2);
  assert.deepEqual(await v.getSigningKey(ADDR_A as any), SK2);
  const sm = await bare(e).forContract(META).get('cg~s~' + ADDR_A); assert.equal(sm.generation, 2); assert.equal(sm.stateHash, H(SK2));
  const ex = await v.exportSigningKeys();
  await v.removeSigningKey(ADDR_A as any); assert.equal(await v.getSigningKey(ADDR_A as any), null);
  await v.importSigningKeys(ex, { conflictStrategy: 'skip' });
  assert.deepEqual(await v.getSigningKey(ADDR_A as any), SK2); assert.equal((await bare(e).forContract(META).get('cg~s~' + ADDR_A)).generation, 4);
  await v.clearSigningKeys(); assert.equal(await v.getSigningKey(ADDR_B as any), null); assert.equal((await bare(e).forContract(META).get('cg~s~' + ADDR_B)).tombstone, true);
  const v2 = await open(e, { signingKeys: 'include', signingKeyDelegate: undefined }); await v2.setSigningKey(ADDR_B as any, SK1);
  assert.deepEqual(await bare(e).getSigningKey(ADDR_B as any), SK1, 'bare Level reads it (V-I7)');
});

// ---------- signing keys with points (portable's members): same 1.2.4 order, 1.2.6 locks, 1.3.2 expect as states
const SKO = { signingKeys: 'include' as const, signingKeyDelegate: undefined };
const skMeta = async (e: Env) => (await bare(e).forContract(META).get('cg~s~' + ADDR_A)) as any;
for (const c of [
  { name: 'importSigningKeyRecord copy onto a key', pre: async (v: Vault) => { await v.setSigningKey(ADDR_A as any, SK1); }, before: SK1, after: SK2, mode: 'copy' as const },
  { name: 'importSigningKeyRecord copy (no key yet)', pre: async () => {}, before: null, after: SK2, mode: 'copy' as const },
  { name: 'importSigningKeyRecord rollback', pre: async (v: Vault) => { await v.setSigningKey(ADDR_A as any, SK1); await v.setSigningKey(ADDR_A as any, SK2); }, before: SK2, after: SK1, mode: 'rollback' as const },
  { name: 'importSigningKeyRecord tombstone (key null)', pre: async (v: Vault) => { await v.setSigningKey(ADDR_A as any, SK1); }, before: SK1, after: null, mode: 'copy' as const },
]) {
  const run = async (v: Vault) => {
    const m = await v.signingKeyMeta(ADDR_A);
    const expect = m ? { generation: m.generation, stateHash: m.stateHash } : null;
    const point = { v: 2 as const, root: m?.root ?? 'R', lineage: 'other.l1', generation: 7, ancestry: [], stateHash: H(c.after), ...(c.after === null ? { tombstone: true as const } : {}) };
    await v.importSigningKeyRecord(ADDR_A, c.after, point, expect, c.mode);
  };
  const probe = env(); const pv = await open(probe, SKO); await c.pre(pv);
  const w0 = probe.db.writes; await run(pv); const n = probe.db.writes - w0;
  await check(`V-I1/V-I2/V-I4/V-I11 signing keys: cut before each of the ${n} writes of "${c.name}": settled cg~s~ meta, H(key) = stateHash, key ∈ {before, after}, generation as for states`, async () => {
    assert.ok(n >= 2, 'mark + Level write + final meta');
    for (let k = 0; k < n; k++) {
      const e = env(); const v = await open(e, SKO); await c.pre(v);
      const gBefore = (await v.signingKeyMeta(ADDR_A))?.generation ?? 0;
      e.db.arm(k);
      await assert.rejects(run(v), /crashed/, `cut ${k} must interrupt`);
      e.db.restart();
      const v2 = await open(e, SKO);
      const m = await v2.signingKeyMeta(ADDR_A);
      const raw = await skMeta(e);
      assert.ok(!raw || !raw.next, `cut ${k}: no next mark left after settle`);
      const key = await bare(e).getSigningKey(ADDR_A as any);
      assert.equal(m?.stateHash ?? 'absent', H(key), `cut ${k}: H(key) = meta.stateHash`);
      const isAfter = H(key) === H(c.after), isBefore = H(key) === H(c.before);
      assert.ok(isAfter || isBefore, `cut ${k}: the key is the one before or after`);
      const gAfter = c.mode === 'copy' ? 7 : Math.max(7, gBefore) + 1; // (I447: after both)
      assert.equal(m?.generation ?? 0, isAfter ? gAfter : gBefore, `cut ${k}: generation`);
      if (isAfter && c.mode === 'rollback') assert.ok(m!.lineage.startsWith(v2.vaultId + '.') && m!.ancestry[1]?.lineage === 'other.l1', `cut ${k}: rollback lineage + ancestry (1.3.2)`);
      assert.ok(!e.events.some((x) => x.code === 'outside-write'), `cut ${k}: not an outside write`);
      if (m) assert.ok((await indexRow(e)).signing.includes(ADDR_A), `cut ${k}: V-I5 the signing index holds the key`);
      assert.ok((await v2.listSigningKeys()).includes(ADDR_A) === !!m, `cut ${k}: listSigningKeys = keys with a meta`);
    }
  });
}
await check(`signing keys with points: expect checked under the key lock (VaultRaceError, nothing written); 'off' refuses all three; locks all(shared) -> s~<addr> -> index, never reversed`, async () => {
  const ol = orderedLocks(); const e = { ...env(), locks: ol.locks }; const v = await open(e, SKO);
  await v.setSigningKey(ADDR_A as any, SK1);
  const m = (await v.signingKeyMeta(ADDR_A))!;
  assert.equal(m.key, 's~' + ADDR_A); assert.equal(m.generation, 1); assert.equal(m.stateHash, H(SK1));
  const pt = { v: 2 as const, root: 'R', lineage: 'o.l', generation: 3, ancestry: [], stateHash: H(SK2) };
  const rows0 = [...(await rawRows(e)).entries()].sort().join('|');
  await assert.rejects(v.importSigningKeyRecord(ADDR_A, SK2, pt, { generation: 1, stateHash: H(SK2) }, 'copy'), VaultRaceError);
  await assert.rejects(v.importSigningKeyRecord(ADDR_A, SK2, pt, null, 'copy'), VaultRaceError);
  await assert.rejects(v.importSigningKeyRecord(ADDR_A, SK2, { ...pt, stateHash: H(SK1) }, { generation: 1, stateHash: H(SK1) }, 'copy'), InvalidArgumentError);
  await assert.rejects(v.importSigningKeyRecord(ADDR_B, SK2, pt, null, 'rollback'), InvalidArgumentError);
  await assert.rejects(v.signingKeyMeta(META), InvalidArgumentError);
  assert.equal([...(await rawRows(e)).entries()].sort().join('|'), rows0, 'every refusal wrote nothing');
  await Promise.all([v.importSigningKeyRecord(ADDR_A, SK2, pt, { generation: 1, stateHash: H(SK1) }, 'copy'), v.listSigningKeys(), v.signingKeyMeta(ADDR_B), v.setSigningKey(ADDR_B as any, SK1), v.forContract(ADDR_A).set('k', { n: 1n })]);
  assert.deepEqual(ol.violations, []);
  assert.ok([...ol.names].some((x) => x.endsWith(':s~' + ADDR_A)), 'the signing slot lock was taken');
  assert.deepEqual(await v.getSigningKey(ADDR_A as any), SK2);
  assert.deepEqual([...await v.listSigningKeys()].sort(), [ADDR_A, ADDR_B].sort());
  const off = await open(env());
  for (const p of [off.signingKeyMeta(ADDR_A), off.listSigningKeys(), off.importSigningKeyRecord(ADDR_A, SK1, pt, null, 'copy')]) await assert.rejects(p, VaultSigningKeysOffError);
  e.chain.g = G2; const v3 = await open(e, SKO);
  await assert.rejects(v3.importSigningKeyRecord(ADDR_A, SK1, { ...pt, stateHash: H(SK1) }, { generation: 3, stateHash: H(SK2) }, 'copy'), VaultNetworkError);
  assert.equal((await v3.signingKeyMeta(ADDR_A))!.generation, 3, 'foreign-network: reads only');
});

// ---------- network anchor (1.6)
await check('1.6: offline at open -> unchecked, writes allowed; the next write reads the network and records it; genesis or networkId change -> foreign-network', async () => {
  const e = env(); e.chain.offline = true; const v = await open(e);
  assert.equal((await v.environment()).network, 'unchecked');
  e.chain.offline = false;
  await v.forContract(ADDR_A).set('k', { n: 1n });
  const n = await v.network(); assert.equal(n.state, 'same'); assert.equal(n.recorded!.genesis, 'ab'.repeat(32));
  assert.equal((await bare(e).forContract(META).get('cg~vault')).networkSince, 'created');
  const vOther = await open(e, { networkId: 'preview' }); assert.equal((await vOther.network()).state, 'foreign-network');
  await assert.rejects(vOther.forContract(ADDR_A).set('k', { n: 2n }), VaultNetworkError);
  const e2 = env(); const v2 = await open(e2); await v2.create(ADDR_A, 'k', 0); assert.equal((await bare(e2).forContract(META).get('cg~vault')).networkSince, 'created');
  e2.chain.g = '0x' + G2.toUpperCase(); assert.equal((await v2.network()).state, 'foreign-network');
  await assert.rejects(v2.forContract(ADDR_A).set('k', 1), VaultNetworkError, 'a running vault sees the change on network()');
});

// ---------- configuration and environment
await check('createVault refuses a bad config before writing anything; environment() reports locks, signing mode, password source', async () => {
  const e = env();
  for (const bad of [{ name: '' }, { accountId: '' }, { password: 'x' as any }, { networkId: '' }, { chain: undefined, indexerUri: undefined }, { locks: undefined }, { levelFactory: undefined }, { signingKeys: 'all' as any }]) {
    await assert.rejects(open(e, bad as any), VaultConfigError, JSON.stringify(bad));
  }
  assert.equal((await rawRows(e)).size, 0, 'nothing written');
  const pw: any = () => PW; pw.passwordSource = 'device-secret';
  const v = await open(e, { password: pw });
  const env1 = await v.environment();
  assert.deepEqual({ ...env1, opaqueKeys: env1.opaqueKeys.length }, { persisted: 'unknown', webLocks: false, indexedDB: false, signingKeys: 'off', network: 'same', passwordSource: 'device-secret', opaqueKeys: 0 });
  assert.equal(typeof v.vaultId, 'string'); assert.equal(v.scope, 'acct-1');
  await assert.rejects(open(e, { accountId: 'acct-1', password: () => PW }).then(async (x) => { await x.forContract(ADDR_A).set('k', 1); return x; }).then(() => { throw new Error('ok'); }), /ok/);
});
await check('I434: environment() of a store with one damaged row answers for the rest; list() names the damaged one', async () => {
  const e = env(), v = await open(e), A = v.forContract(ADDR_A); await A.set('bad', { a: undefined }); await A.set('good', { a: undefined });
  const [k, x] = [...await rawRows(e)].find(([n]) => n.endsWith(`cg~m~${key(ADDR_A, 'bad')}`))!; if (e.db.status !== 'open') await e.db.open(); await e.db.put(k, `${x.slice(0, 60)}${x[60] === 'A' ? 'B' : 'A'}${x.slice(61)}`); await e.db.close();
  assert.deepEqual((await v.environment()).opaqueKeys, [key(ADDR_A, 'good')]); assert.deepEqual((await v.list()).unreadable, [key(ADDR_A, 'bad')]);
});
await check('changePassword: delegated under the exclusive lock; meta rows move with the states (one sub-store); old password then refused', async () => {
  const e = env(); const v = await open(e); await v.forContract(ADDR_A).set('k', { n: 1n });
  const NEW = 'Brand-New!Passw0rd-x'; let cur = PW;
  const v2 = await open(e, { password: () => cur });
  const r = await v2.changePassword(() => PW, () => NEW, { onlyStore: true }); cur = NEW;
  assert.ok(r.entriesMigrated >= 4, 'states and META rows');
  assert.deepEqual(await v2.forContract(ADDR_A).get('k'), { n: 1n }); assert.equal((await v2.meta(ADDR_A, 'k'))!.generation, 1);
  await assert.rejects(open(e));
});
await check('clear(): tombstones this contract\'s indexed keys, removes its other Level states too, leaves other contracts', async () => {
  const e = env(); const v = await open(e);
  await v.forContract(ADDR_A).set('a', 1); await v.forContract(ADDR_B).set('b', 2); await bare(e).forContract(ADDR_A).set('unknown', 3);
  await v.forContract(ADDR_A).clear();
  assert.equal(await bare(e).forContract(ADDR_A).get('a'), null); assert.equal(await bare(e).forContract(ADDR_A).get('unknown'), null);
  assert.equal(await v.forContract(ADDR_B).get('b'), 2); assert.equal((await v.meta(ADDR_A, 'a'))!.tombstone, true);
});

// ---------- REPORT 2026-12-22 §2 바 / 사
await check('REPORT §2 바: two vaults on one store in one process, each made with its own memoryLocks() call (the README Node line): 20/20 one create() goes in, 0/20 update() lost; control: two isolated lock tables lose writes', async () => {
  assert.equal(memoryLocks(), memoryLocks(), 'one lock table per process');
  const round = async (mk: () => ReturnType<typeof memoryLocks>, i: number) => {
    const db = new CrashLevel(); const chain = fakeChain(); const name = `vt-two-${i}-${Math.random().toString(36).slice(2, 8)}`;
    const mkv = () => createVault({ name, accountId: 'acct-1', password: () => PW, networkId: 'undeployed', chain, locks: mk(), levelFactory: () => db as any, signingKeyDelegate: null });
    const a = await mkv(), b = await mkv();
    const rs = await Promise.allSettled([a.create(ADDR_A, 's', { sk: 'a' }), b.create(ADDR_A, 's', { sk: 'b' })]);
    const won = rs.filter((r) => r.status === 'fulfilled') as PromiseFulfilledResult<{ sk: string }>[];
    const stored = (await a.open<{ sk: string }>(ADDR_A, 's')).sk;
    await a.create(ADDR_A, 'n', { n: 0 });
    await Promise.all([a, b].map((v) => (async () => { for (let j = 0; j < 5; j++) await v.update<{ n: number }>(ADDR_A, 'n', (c) => ({ n: c!.n + 1 })); })()));
    const n = (await b.open<{ n: number }>(ADDR_A, 'n')).n;
    return { both: won.length === 2, wrong: won.some((r) => r.value.sk !== stored), lost: n !== 10 };
  };
  const tally = async (mk: () => ReturnType<typeof memoryLocks>) => {
    const t = { both: 0, wrong: 0, lost: 0 };
    for (let i = 0; i < 20; i++) { const r = await round(mk, i); t.both += +r.both; t.wrong += +r.wrong; t.lost += +r.lost; }
    return t;
  };
  const shared = await tally(() => memoryLocks());
  const control = await tally(() => isolatedLocks());
  console.log(`  memoryLocks() per vault: both create() resolved ${shared.both}/20, a caller holds a secret not stored ${shared.wrong}/20, update() lost ${shared.lost}/20`);
  console.log(`  control isolatedLocks() per vault: both ${control.both}/20, wrong ${control.wrong}/20, lost ${control.lost}/20`);
  assert.deepEqual(shared, { both: 0, wrong: 0, lost: 0 });
  assert.ok(control.both + control.lost > 0, 'the control (one table per vault, as before) loses');
});
await check('REPORT §2 사: importRecord copy keeps point.undone on a tombstone (portable\'s put-back mark), refuses it on a live state, and the next write drops it', async () => {
  const e = env(); const v = await open(e); const ref = { contractAddress: ADDR_A, privateStateId: 'u' };
  const live = { v: 2 as const, root: 'o.r', lineage: 'o.x', generation: 3, ancestry: [], stateHash: H({ n: 5n }), undone: true as const };
  await assert.rejects(v.importRecord(ref, { n: 5n }, live, null, 'copy'), InvalidArgumentError);
  assert.equal(await v.meta(ADDR_A, 'u'), null, 'nothing written');
  const tomb = { v: 2 as const, root: 'o.r', lineage: `${v.vaultId}.put-back`, generation: 4, ancestry: [{ lineage: 'o.x', generation: 3 }], stateHash: 'absent', tombstone: true as const, undone: true as const };
  await v.importRecord(ref, null, tomb, null, 'copy');
  const m = (await v.meta(ADDR_A, 'u'))!;
  assert.equal(m.tombstone, true); assert.equal(m.undone, true);
  await v.forContract(ADDR_A).set('u', { n: 6n });
  const m2 = (await v.meta(ADDR_A, 'u'))!;
  assert.equal(m2.undone, undefined, 'a write drops the mark'); assert.equal(m2.generation, 5);
  await v.forContract(ADDR_A).remove('u');
  assert.equal((await v.meta(ADDR_A, 'u'))!.undone, undefined, 'a later remove is a plain tombstone');
});

await check('record() (CONTRACTS 3.3.3 memo): one encrypted row per name, read-change-write under its own lock, never in list() or an archive, kept by clearAll and changePassword', async () => {
  let cur = PW; const NEW = 'Another-Vault-Pass!7w'; const e = env(); const v = await open(e, { password: () => cur });
  assert.equal(await v.record('note'), null); assert.deepEqual(await v.record('note', () => ({ marker: 'record-marker-1', n: 0 })), { marker: 'record-marker-1', n: 0 });
  await Promise.all(Array.from({ length: 10 }, () => v.record<any>('note', (c) => ({ ...c, n: c.n + 1 })))); assert.equal((await v.record<any>('note'))!.n, 10, 'no change lost');
  assert.equal((await v.record<any>('note', () => undefined))!.n, 10, 'undefined changes nothing');
  await v.forContract(ADDR_A).set('a', { n: 1n }); assert.deepEqual((await v.list()).entries.map((x) => x.privateStateId), ['a']);
  assert.ok((await metaRowNames(e)).includes('cg~r~note')); await v.clearAll(); assert.equal((await v.record<any>('note'))!.n, 10);
  await v.changePassword(() => PW, () => NEW, { onlyStore: true }); cur = NEW; assert.equal((await v.record<any>('note'))!.n, 10);
  for (const bad of ['', 'A', 'a b', '../x', 'x'.repeat(33), 7 as any]) await assert.rejects(v.record(bad), InvalidArgumentError);
});

summary('vault unit');
void stateHash;
