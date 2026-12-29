// I460: a walletProvider.balanceTx that is not the wallet connector may SEND the transaction itself (a server that pays, submits and waits for the receipt). Asking it is the hand-over: the
// entry is 'submitting', with the ids the chain will show, before it is asked. No answer, a dead page and a network error are "it may have gone", never "nothing was sent"; a plain no is a no.
//   node test/balance.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import * as L from '@midnightntwrk/ledger-v9';
import { onlyBalances } from '../src/browser.ts';
import { drawKey, nameOf, Contracts } from './authority.fixture.ts';
import { fresh, join, said, state, until, wait } from './backup-first.fixture.ts';
import { Device, SPEC as DEPLOY, block, edit, expire, landed, memoryWorld, sent } from './deploy.fixture.ts';
import { fakeProviders, type Hooks } from './start.fixture.ts';

const tests: [string, () => Promise<void>][] = [], test = (name: string, fn: () => Promise<void>) => { tests.push([name, fn]); };

/** A device whose balanceTx is a server's. how: what the server does with the next transaction; without it, it only pays. */
function world(how?: 'lands, no answer' | 'waits, no answer' | 'lands, never answers' | 'lands' | 'no' | 'no funds' | 'pays' | 'pays, other bytes' | 'sends, says no') {
  const io = memoryWorld(), w = { io, how, d: new Device(io), asked: 0, submits: 0, hooks: {} as Hooks, entry: undefined as any, atAsk: undefined as any, open, again };
  const providers = () => {
    const x: any = fakeProviders(io, w.hooks), submit = x.midnightProvider.submitTx;
    x.walletProvider.balanceTx = async (tx: any) => {
      w.asked++; const now = w.how; w.atAsk = [...(await w.d.journal.list()).entries, ...(await w.d.deploys.list()).entries];
      if (now === 'sends, says no') edit(io, (x) => { x.mempool[tx.id] = true; });
      if (now === 'no' || now === 'sends, says no') throw Object.assign(new Error('no'), { type: 'DAppConnectorAPIError', code: 'Rejected' });
      if (now === 'no funds') throw Object.assign(new Error('could not balance dust'), { _tag: 'Wallet.InsufficientFunds' });
      if (now?.startsWith('lands')) edit(io, (x) => { x.landed[tx.id] ??= Object.keys(x.landed).length + 1; }); if (now?.startsWith('waits')) edit(io, (x) => { x.mempool[tx.id] = true; });
      if (now?.endsWith('no answer')) throw new TypeError('Failed to fetch'); if (now?.endsWith('never answers')) await new Promise(() => {});
      return now === 'pays, other bytes' ? { ...tx, paid: true } : tx;
    };
    x.midnightProvider.submitTx = async (tx: any) => { w.submits++; w.entry = (await w.d.journal.list()).entries[0]; return w.how === 'lands' ? 'delegated-to-the-server' : submit(tx); };
    return x;
  };
  async function open(more: any = {}) { return w.d.open({}, { ...more, opts: { providers: providers(), ...more.opts } }); }
  async function again(more: any = {}) { w.d = await w.d.died(); return open(more); }
  return w;
}
const votes = async (s: any) => (await state(s)).votes;

test('the ids of a proven transaction are the ones the chain shows, whoever pays and binds it (the real ledger)', async () => {
  const ids = (x: any): string[] => x.identifiers().map(String), ttl = new Date(Date.now() + 3.6e6), key = L.ZswapSecretKeys.fromSeed(new Uint8Array(32).fill(7)), raw = L.shieldedToken().raw;
  const made = () => L.Transaction.fromParts('undeployed', undefined, undefined, L.Intent.new(ttl).addDeploy(new L.ContractDeploy(new L.ContractState())));
  const prove = (t: any): Promise<any> => t.prove({ lookupKey: async () => undefined, check: async () => [], prove: async () => new Uint8Array(100) }, L.CostModel.initialCostModel());
  const p = await prove(made()), was = ids(p), b = p.bind(); assert.ok(was.length); assert.deepEqual(ids(b), was); assert.deepEqual(ids(L.Transaction.deserialize('signature', 'proof', 'binding', b.serialize())), was);
  const c = L.createShieldedCoinInfo(raw, 5n), pay: any = L.Transaction.fromPartsRandomized('undeployed', L.ZswapOffer.fromOutput(L.ZswapOutput.new(c, 0, key.coinPublicKey, key.encryptionPublicKey), raw, 5n), undefined, L.Intent.new(ttl)).mockProve();
  for (const all of [b.merge(pay), pay.merge(b)]) for (const id of was) assert.ok(ids(all).includes(id), 'merged with what the payer adds');
  const q = await prove(made()), before = ids(q), seg = [...q.intents.keys()][0], it = q.intents.get(seg); it.guaranteedUnshieldedOffer = L.UnshieldedOffer.new([], [{ value: 1n, owner: '11'.repeat(32), type: L.unshieldedToken().raw }], []); q.intents = new Map([[seg, it]]);
  assert.deepEqual(ids(q.bind()), before, 'paid in place, before it is bound');
});
test('the server sent it and its answer is lost: the press hears the result from the chain, saved once; not there yet: "checking", and the same press sends nothing', async () => {
  { const w = world('lands, no answer'), s = await w.open(), c = await fresh(s), r = await c.vote(1n); assert.equal(said(r), 'ok'); assert.deepEqual([landed(w.io).length, await votes(s), w.asked, w.submits], [1, 1, 1, 0]); assert.deepEqual([w.atAsk[0].phase, w.atAsk[0].txIds, w.atAsk[0].tx], ['submitting', landed(w.io), undefined], 'written before it was asked'); s.stop(); }
  const w = world('waits, no answer'), s = await w.open(), c = await fresh(s), r = await c.vote(1n); assert.equal(r.ok, false); assert.equal(r.sendAgain, false, said(r)); assert.notEqual(r.status, 'not-sent', r.advice.text); assert.doesNotMatch(r.advice.text, /nothing was sent|not sent/i);
  const two = await c.vote(1n); assert.equal(two.sendAgain, false); assert.deepEqual([w.asked, sent(w.io).length], [1, 1]);
  edit(w.io, (x) => { for (const id of Object.keys(x.mempool)) x.landed[id] = 1; x.mempool = {}; }); await s.recover(); assert.equal(await votes(s), 1); s.stop();
});
test('the page dies while the server waits for the receipt: opened again it is saved; one that never landed is let go when its time is over', async () => {
  const w = world('lands, never answers'); let s = await w.open(), c = await fresh(s); void c.vote(1n).catch(() => {}); await until('it landed', () => landed(w.io).length === 1); await wait(5);
  s = await w.again(); await s.recover(); assert.equal(await votes(s), 1); c = await join(s); await c.vote(1n); assert.deepEqual([landed(w.io).length, w.asked], [1, 1], 'the same press: told, not sent'); s.stop();
  const v = world('waits, no answer'); s = await v.open(); c = await fresh(s); await c.vote(1n); s = await v.again(); c = await join(s); assert.equal((await c.vote(1n)).sendAgain, false); expire(v.io); v.how = undefined; const r = await c.vote(1n); assert.equal(said(r), 'ok', r.advice?.text); assert.deepEqual([landed(v.io).length, await votes(s)], [1, 1]); s.stop();
});
test('a plain no, or not enough to pay: said as that, and the next press goes at once', async () => {
  for (const [how, code] of [['no', 'wallet-refused'], ['no funds', 'not-enough-funds']] as const) {
    const w = world(how), s = await w.open(), c = await fresh(s), r = await c.vote(1n); assert.deepEqual([r.ok, r.sendAgain, r.advice.code], [false, true, code], r.advice.text);
    w.how = undefined; const two = await c.vote(1n); assert.equal(said(two), 'ok', two.advice?.text); assert.deepEqual([landed(w.io).length, await votes(s), w.asked], [1, 1, 2]); s.stop();
  }
});
test('what comes back paid goes to submitTx as ever, and its bytes are in the entry before; a server that sent it and says so is not a second request', async () => {
  { const w = world('pays, other bytes'), s = await w.open(), c = await fresh(s); assert.equal(said(await c.vote(1n)), 'ok'); assert.deepEqual([w.submits, landed(w.io).length, await votes(s)], [1, 1, 1]); assert.equal(JSON.parse(Buffer.from(w.entry.tx, 'hex').toString()).paid, true); s.stop(); }
  const w = world('lands'), s = await w.open(), c = await fresh(s); assert.equal(said(await c.vote(1n)), 'ok'); assert.deepEqual([landed(w.io).length, await votes(s)], [1, 1]); s.stop();
});
test('the wallet connector, and a balanceTx marked onlyBalances(), are what they were: no answer from it is "not sent", and its entry goes', async () => {
  for (const by of ['connector', 'mark'] as const) {
    const io = memoryWorld(), d = new Device(io), x: any = fakeProviders(io); let no = true; const f = async (tx: any) => { if (no) throw new TypeError('Failed to fetch'); return tx; }; x.walletProvider.balanceTx = by === 'mark' ? onlyBalances(f) : f;
    const s = await d.open({}, { opts: { providers: x, ...(by === 'connector' ? { wallet: { balanceUnsealedTransaction: async () => {}, getShieldedAddresses: async () => ({ shieldedAddress: 'a', shieldedCoinPublicKey: '', shieldedEncryptionPublicKey: '' }) } } : {}) } } as any);
    const c = await fresh(s), r = await c.vote(1n); assert.deepEqual([r.status, r.sendAgain], ['not-sent', true], `${by}: ${r.advice?.text}`); assert.equal((await d.journal.list()).entries.length, 0); no = false; assert.equal(said(await c.vote(1n)), 'ok', by); s.stop();
  }
});
test('steps(): the answer for the first step is lost: it is that step, and the others go on after it; each lands once', async () => {
  const w = world('lands, no answer'), s = await w.open(); await fresh(s); const j: any = await s.join({ contractAddress: 'a1'.repeat(32), privateStateId: 'voter', compiledContract: { name: 'Voting' } }); assert.ok(j.ok);
  const go = () => j.contract.steps('work', { vote: (c: any) => c.callTx.vote(1n), reveal: (c: any) => c.callTx.reveal(2n) }); let r = await go(); if (!r.ok) r = await go(); assert.ok(r.ok, r.advice?.text); assert.deepEqual([landed(w.io).length, await votes(s)], [2, 2]); s.stop();
});
test('deploy(): the server deployed it and its answer is lost, or the page died: it is that contract, and no second one', async () => {
  for (const how of ['lands, no answer', 'lands, never answers'] as const) {
    const w = world(how); let s = await w.open(); const p = s.deploy(DEPLOY).catch(() => null); await until('it landed', () => landed(w.io).length === 1); await wait(5);
    assert.equal(w.atAsk[0]?.phase, 'submitting', 'written before it was asked'); assert.deepEqual(w.atAsk[0].txIds, landed(w.io));
    if (how.endsWith('never answers')) { s = await w.again(); assert.deepEqual(s.recovered.map((x: any) => [x.outcome, x.advice.code]), [['stored', 'deployed']]); }
    const r: any = how.endsWith('never answers') ? await s.deploy(DEPLOY) : await p; assert.equal(r.ok, !how.endsWith('never answers'), r.advice?.text); if (!r.ok) assert.equal(r.sendAgain, false); assert.equal(r.contractAddress, w.d.made[0].address);
    assert.deepEqual([landed(w.io).length, w.asked], [1, 1]); assert.ok(await s.vault.getSigningKey(r.contractAddress), 'its key is kept'); s.stop();
  }
});
test('deploy(): the server said no although it had sent it, and it lands while the next press makes its own: the server is not asked for a second contract', async () => {
  const w = world('sends, says no'), s = await w.open(), one: any = await s.deploy(DEPLOY); assert.deepEqual([one.ok, one.sendAgain], [false, true], one.advice?.text); w.how = undefined; w.hooks.proved = () => { w.hooks.proved = undefined; block(w.io); };
  const two: any = await s.deploy(DEPLOY); assert.equal(w.hooks.proved, undefined, 'it was made'); assert.equal(w.asked, 1, two.advice?.text); assert.deepEqual([landed(w.io).length, two.contractAddress], [1, w.d.made[0].address]); s.stop();
});
test('replaceAuthority(): the new key is on this device before the server has it, and is the one that is used once it landed', async () => {
  const w = world(), chain = new Contracts(w.io); const s = await w.open({ authority: chain.tools() }), made: any = await s.deploy(DEPLOY); assert.ok(made.ok, made.advice?.text); const a = made.contractAddress; chain.at.set(a, { key: nameOf(await s.vault.getSigningKey(a)), counter: 0n });
  w.how = 'lands, no answer'; const k = drawKey(), r: any = await s.replaceAuthority({ compiledContract: DEPLOY.compiledContract, contractAddress: a, signingKey: k } as any); assert.notEqual(r.status, 'not-sent', r.advice?.text); await s.recover();
  assert.equal(nameOf(await s.vault.getSigningKey(a as any)), chain.now(a).key); assert.equal(chain.now(a).key, nameOf(k)); s.stop();
});
test('cancel: a server that was asked cannot be stopped, and nobody says that it was', async () => {
  const w = world('lands, never answers'), s = await w.open(), c = await fresh(s), p = c.vote(1n); await until('it was asked', () => w.asked === 1);
  for (const x of await s.recover()) assert.equal(x.cancel, undefined, 'no button that would stop it'); assert.equal(said(await p), 'ok'); assert.equal(await votes(s), 1); s.stop();
});

let n = 0; for (const [name, fn] of tests) { if (process.argv[2] && !name.includes(process.argv[2])) continue; try { await fn(); } catch (e) { console.error(`FAILED ${name}`); throw e; } n++; console.log(`ok I460 ${name}`); }
console.log(`balance unit: ${n} ok`); process.exit(0);
