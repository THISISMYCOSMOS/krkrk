import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chain, makeRig, tmp, ADDR, PSID, PASSWORD, type Hooks } from './harness.ts';
import { PendingTransactionError, CallFailedError } from '../src/index.ts';

const fresh = async () => { const chain = new Chain(); await chain.init(); return { chain, dir: tmp() }; };
const until = async (f: () => boolean) => { for (let i = 0; i < 400 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(f(), 'hook not reached'); };
/** Start a call that "dies" (never settles) when the hook fires; returns once it has. */
async function dieAt(hookName: keyof Hooks, dir: string, chain: Chain, extra = {}) {
  let hit = false;
  const hooks: Hooks = { [hookName]: () => { hit = true; return 'hang'; } } as any;
  const r = makeRig(dir, chain, hooks, extra); await r.seed({ step: 3n, calls: 0n });
  r.contract.callTx.increment().catch(() => {});
  await until(() => hit);
  return r;
}
const journal = (r: ReturnType<typeof makeRig>) => r.guard.pending(PSID);

test('normal call: state and chain advance, journal is clean', async () => {
  const { chain, dir } = await fresh(); const r = makeRig(dir, chain); await r.seed({ step: 2n, calls: 0n });
  await r.contract.callTx.increment();
  assert.equal(chain.value(), 2);
  assert.deepEqual(await r.state(), { step: 2n, calls: 1n });
  assert.equal(await journal(r), null);
  assert.deepEqual(r.warnings, []);
});

test('page reload while the call is pending (tx on chain, state not yet stored) -> state recovered', async () => {
  const { chain, dir } = await fresh();
  const dead = await dieAt('afterFinalizedBeforeSet', dir, chain);
  assert.equal(chain.value(), 3);
  assert.equal((await dead.state())!.calls, 0n); // the official provider never got to store it
  const r2 = makeRig(dir, chain); // reload
  assert.deepEqual(await r2.guard.recover([PSID]), { [PSID]: { outcome: 'applied' } });
  assert.deepEqual(await r2.state(), { step: 3n, calls: 1n });
  await r2.contract.callTx.increment(); // and it keeps working from the recovered state
  assert.deepEqual(await r2.state(), { step: 3n, calls: 2n });
  assert.equal(chain.value(), 6);
});

test('reload right after submit was sent (txId journaled) -> applied; recovery is idempotent', async () => {
  const { chain, dir } = await fresh();
  await dieAt('afterSubmitSent', dir, chain);
  const r2 = makeRig(dir, chain);
  assert.equal((await r2.guard.recover([PSID]))[PSID].outcome, 'applied');
  assert.equal((await r2.guard.recover([PSID]))[PSID].outcome, 'clean');
  assert.equal((await r2.state())!.calls, 1n);
});

test('crash right after submit WITHOUT identify(): the landed tx is not guessed at, a probe settles it', async () => {
  const { chain, dir } = await fresh(); const noId = { identify: undefined };
  await dieAt('afterSubmitSent', dir, chain, noId);
  const r2 = makeRig(dir, chain, {}, noId);
  assert.equal((await r2.guard.recover([PSID]))[PSID].outcome, 'pending');
  const r3 = makeRig(dir, chain, {}, { ...noId, probe: async () => (chain.value() === 3 ? 'applied' : 'not-applied') });
  assert.equal((await r3.guard.recover([PSID]))[PSID].outcome, 'applied');
  assert.equal((await r3.state())!.calls, 1n);
});

test('the same call arriving at the chain only after the reload: not found yet -> held back, never guessed', async () => {
  const { chain, dir } = await fresh();
  // died after the txId was journaled but the tx is not on the indexer yet
  const dead = await dieAt('afterSubmitSent', dir, chain); chain.txs.clear();
  const r2 = makeRig(dir, chain);
  assert.equal((await r2.guard.recover([PSID]))[PSID].outcome, 'pending');
  await assert.rejects(r2.contract.callTx.increment(), PendingTransactionError);
  chain.txs.set((await journal(r2))!.txId!, { status: 'SucceedEntirely', apply: () => {} }); // indexer catches up
  assert.equal((await r2.guard.recover([PSID]))[PSID].outcome, 'applied');
  void dead;
});

test('crash before the tx left the machine, no txId known: held back; probe decides; or the person decides', async () => {
  const { chain, dir } = await fresh(); const noId = { identify: undefined };
  await dieAt('beforeSubmitSent', dir, chain, noId);
  const r2 = makeRig(dir, chain, {}, noId);
  assert.equal((await r2.guard.recover([PSID]))[PSID].outcome, 'pending');
  const e: any = await r2.contract.callTx.increment().catch((x: any) => x);
  assert.ok(e instanceof PendingTransactionError && e.needsDecision);
  const r3 = makeRig(dir, chain, {}, { ...noId, probe: async () => 'not-applied' });
  assert.equal((await r3.guard.recover([PSID]))[PSID].outcome, 'discarded');
  assert.equal((await r3.state())!.calls, 0n);
  // manual path
  const d2 = tmp(); await dieAt('beforeSubmitSent', d2, chain, noId);
  const r4 = makeRig(d2, chain, {}, noId); await r4.guard.resolveManually(PSID, 'discarded');
  await r4.contract.callTx.increment(); assert.equal((await r4.state())!.calls, 1n);
});

test('with identify(): crash before send -> after TTL+grace the dead tx is discarded, state untouched', async () => {
  const { chain, dir } = await fresh();
  const identify = () => 'known-tx-id';
  await dieAt('beforeSubmitSent', dir, chain, { identify });
  const r2 = makeRig(dir, chain, {}, { identify });
  assert.equal((await r2.guard.recover([PSID]))[PSID].outcome, 'pending');
  chain.clock += (600 + 60) * 1000 + 1;
  assert.equal((await r2.guard.recover([PSID]))[PSID].outcome, 'discarded');
  assert.equal((await r2.state())!.calls, 0n);
  assert.equal(chain.value(), 0);
});

test('cut connection: tx landed but the reply was lost -> probe settles it as applied', async () => {
  const { chain, dir } = await fresh();
  const r = makeRig(dir, chain, { lostReply: () => true }, { identify: undefined, probe: async () => (chain.value() === 3 ? 'applied' : 'not-applied') });
  await r.seed({ step: 3n, calls: 0n });
  const e: any = await r.contract.callTx.increment().catch((x: any) => x);
  assert.ok(e instanceof CallFailedError); assert.equal(e.outcome, 'applied');
  assert.deepEqual(await r.state(), { step: 3n, calls: 1n });
});

test('crash while proving (witnesses ran, nothing submitted) -> discarded, state and chain untouched', async () => {
  const { chain, dir } = await fresh();
  await dieAt('duringProve', dir, chain);
  const r2 = makeRig(dir, chain);
  assert.equal((await r2.guard.recover([PSID]))[PSID].outcome, 'discarded');
  assert.deepEqual(await r2.state(), { step: 3n, calls: 0n }); assert.equal(chain.value(), 0);
});

test('FailEntirely: state unchanged; retry succeeds exactly once', async () => {
  const { chain, dir } = await fresh(); let n = 0;
  const r = makeRig(dir, chain, { txStatus: () => (n++ === 0 ? 'FailEntirely' : 'SucceedEntirely') });
  await r.seed({ step: 1n, calls: 0n });
  await r.contract.callTx.increment().then(() => assert.fail(), (e: any) => { assert.equal(e.outcome, 'discarded'); assert.match(e.cause.message, /TxFailedError/); });
  assert.equal((await r.state())!.calls, 0n);
  const r2 = makeRig(dir, chain, { txStatus: (() => { let k = 0; return () => (k++ === 0 ? 'FailEntirely' : 'SucceedEntirely'); })() });
  const wrapped = r2.guard.wrapContract({ callTx: r2.callTx }, PSID, { retries: 1, backoffMs: 1 });
  await wrapped.callTx.increment();
  assert.deepEqual(await r2.state(), { step: 1n, calls: 1n }); assert.equal(chain.value(), 1);
});

test('FailFallible: discard by default, apply when asked', async () => {
  for (const [policy, calls] of [['discard', 0n], ['apply', 1n]] as const) {
    const { chain, dir } = await fresh();
    const r = makeRig(dir, chain, { txStatus: () => 'FailFallible' }, { onFailFallible: policy }); await r.seed();
    await assert.rejects(r.contract.callTx.increment(), CallFailedError);
    assert.equal((await r.state())!.calls, calls, policy);
  }
});

test('indexer down while settling: nothing is guessed', async () => {
  const { chain, dir } = await fresh(); let down = false;
  const r = makeRig(dir, chain, { indexerDown: () => down, lostReply: () => (down = true) }); await r.seed();
  const e: any = await r.contract.callTx.increment().catch((x: any) => x);
  assert.equal(e.outcome, 'pending'); assert.equal((await r.state())!.calls, 0n);
});

test('move to another device/profile: export, import, pending call travels too', async () => {
  const { chain, dir } = await fresh();
  const a = await dieAt('afterSubmitSent', dir, chain); // device A dies with a landed tx
  const backup = await a.guard.exportAll('Export-Pw-9xQ!tLz7mK2');
  const b = makeRig(tmp(), chain); // device B, empty
  const res = await b.guard.importAll(backup, [PSID], { password: 'Export-Pw-9xQ!tLz7mK2' });
  assert.ok(res.imported >= 2);
  assert.deepEqual(await b.state(), { step: 3n, calls: 1n }); // recovered on B
  await b.contract.callTx.increment(); assert.equal((await b.state())!.calls, 2n);
  // A comes back later with its stale entry: must not roll B's world back or double-apply
  const a2 = makeRig(dir, chain); assert.equal((await a2.guard.recover([PSID]))[PSID].outcome, 'applied');
  assert.equal((await a2.state())!.calls, 1n); // A is behind B (documented: no cross-device merge), but not corrupted
});

test('import keeps newer local state unless overwrite is asked for', async () => {
  const { chain, dir } = await fresh(); const a = makeRig(dir, chain); await a.seed({ step: 1n, calls: 7n });
  const backup = await a.guard.exportAll('Export-Pw-9xQ!tLz7mK2');
  const b = makeRig(tmp(), chain); await b.seed({ step: 1n, calls: 9n });
  await b.guard.importAll(backup, [PSID], { password: 'Export-Pw-9xQ!tLz7mK2' });
  assert.equal((await b.state())!.calls, 9n);
  await b.guard.importAll(backup, [PSID], { password: 'Export-Pw-9xQ!tLz7mK2', overwrite: true });
  assert.equal((await b.state())!.calls, 7n);
});

test('regenerate from keys when the store is empty (new profile, no backup)', async () => {
  const { chain, dir } = await fresh();
  const r = makeRig(dir, chain, {}, { derive: (id) => (id === PSID ? { step: 4n, calls: 0n } : null) });
  await r.contract.callTx.increment();
  assert.deepEqual(await r.state(), { step: 4n, calls: 1n }); assert.equal(chain.value(), 4);
});

test('bypassing the guard is refused while an outcome is unknown, and submit outside a call is refused', async () => {
  const { chain, dir } = await fresh();
  await dieAt('beforeSubmitSent', dir, chain);
  const r2 = makeRig(dir, chain);
  await assert.rejects(r2.callTx.increment(), PendingTransactionError); // raw callTx, no guard.call
  const d = tmp(); const r3 = makeRig(d, chain); await r3.seed();
  await assert.rejects(r3.callTx.increment(), /outside a guarded call/);
});

test('parallel calls are serialised: no lost update', async () => {
  const { chain, dir } = await fresh(); const r = makeRig(dir, chain); await r.seed({ step: 1n, calls: 0n });
  await Promise.all([1, 2, 3, 4, 5].map(() => r.contract.callTx.increment()));
  assert.equal(chain.value(), 5); assert.equal((await r.state())!.calls, 5n);
});

test('witnesses that are not wrapped are caught by the self-check', async () => {
  const { chain, dir } = await fresh(); const r = makeRig(dir, chain); await r.seed();
  // simulate: official stores a state different from what the witnesses reported
  const orig = r.level.forContract(ADDR);
  const set = orig.set.bind(orig);
  r.providers.privateStateProvider.forContract(ADDR).set = async (id: string, s: any) => set(id, { ...s, calls: s.calls + 100n });
  const pv = r.providers.privateStateProvider.forContract.bind(r.providers.privateStateProvider);
  r.providers.privateStateProvider.forContract = (a: string) => { const v = pv(a); const s0 = v.set; v.set = (id: string, s: any) => s0(id, { ...s, calls: s.calls + 100n }); return v; };
  await r.contract.callTx.increment();
  assert.equal(r.warnings.length, 1);
});
void ADDR; void PASSWORD;
