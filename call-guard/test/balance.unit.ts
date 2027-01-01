// I460: a walletProvider.balanceTx that is not the wallet connector may SEND the transaction itself (a server that pays, submits and waits for the receipt). Asking it is the hand-over: the
// entry is 'submitting', with the ids the chain will show, before it is asked. No answer, a dead page and a network error are "it may have gone", never "nothing was sent"; a plain no is a no.
//   node test/balance.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import * as L from '@midnightntwrk/ledger-v9';
import { onlyBalances } from '../src/browser.ts';
import { drawKey, nameOf, Contracts } from './authority.fixture.ts';
import { NEXT_KEY } from '../start/authority.ts';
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
const warned: string[] = []; process.on('warning', (w: any) => { if (w.code === 'CALL_GUARD_MAY_SEND') warned.push(w.message); });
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
/** A wallet that is not the connector and only pays: `first` says no after it sent the first one all the same; the window of the second one stays open until go(). */
async function atTheWindow(press: (c: any, s: any, n: number) => Promise<any>, paid = (tx: any) => tx) {
  const w = world('pays'), io = w.io; let n = 0, subs = 0, go!: () => void; const gate = new Promise<void>((r) => { go = r; });
  const x: any = fakeProviders(io, w.hooks), submit = x.midnightProvider.submitTx; x.walletProvider.balanceTx = async (tx: any) => { w.asked = ++n; if (n === 2) await gate; return paid(tx); };
  x.midnightProvider.submitTx = async (tx: any) => { if (++subs === 1) { edit(io, (y) => { y.mempool[tx.id] = true; }); throw Object.assign(new Error('no'), { type: 'DAppConnectorAPIError', code: 'Rejected' }); } return submit(tx); };
  const s = await w.d.open({}, { opts: { providers: x } } as any), c = await fresh(s), one = await press(c, s, 1); assert.deepEqual([one.ok, one.sendAgain], [false, true], one.advice?.text);
  let r: any; const p = press(c, s, 2).then((y) => (r = y)); await until('the window of the second press is open', () => n === 2 || r, 600_000); assert.equal(n, 2, r?.advice?.text);
  return { io, s, c, w, end: async () => { go(); return p; } };
}
test('a request that was refused, and went all the same, lands while the person is at the wallet: the second one does not go, and nobody says that nothing was sent (whoever paid may have)', async () => {
  const kinds: [string, (c: any, s: any, n: number) => Promise<any>][] = [['another request', (c, _s, n) => c.vote(BigInt(n))], ['a contract', (_c, s) => s.deploy(DEPLOY)]];
  for (const [name, press] of kinds) {
    const x = await atTheWindow(press); block(x.io); assert.equal(landed(x.io).length, 1); const r = await x.end(); block(x.io);
    assert.deepEqual([landed(x.io).length, sent(x.io).length], [1, 1], `${name}: ${said(r)} ${r.advice?.text}`); assert.deepEqual([r.ok, r.sendAgain, r.status], [false, false, 'waiting'], `${name}: ${r.advice?.text}`); assert.doesNotMatch(r.advice.text, /nothing was sent|not sent/i, name);
    const l = [...(await x.w.d.journal.list()).entries, ...(await x.w.d.deploys.list()).entries].filter((e) => !e.refused); assert.deepEqual(l.map((e) => [e.phase, e.tx]), [['submitting', undefined]], `${name}: it may have gone, and nothing here can send it on`);
    assert.ok((await x.s.recover()).some((y: any) => /double-landing|deployed|saved|refused-landed/.test(y.advice.code)), `${name}: the first one is told`); assert.equal(landed(x.io).length, 1); x.s.stop();
  }
});
test('nothing of the first one landed: the second one goes, as ever', async () => {
  const x = await atTheWindow((c, _s, n) => c.vote(BigInt(n))); edit(x.io, (y) => { y.mempool = {}; }); const r = await x.end(); assert.equal(said(r), 'ok', r.advice?.text); assert.deepEqual([landed(x.io).length, sent(x.io).length], [1, 1]); x.s.stop();
});
test('whoever pays gives it a later TTL, and the answer to its hand-over is lost: it is waited for until then, not until the time it had before', async () => {
  const io = memoryWorld(), d = new Device(io), x: any = fakeProviders(io), submit = x.midnightProvider.submitTx; let lose = true; x.walletProvider.balanceTx = async (tx: any) => ({ ...tx, ttl: tx.ttl + 3_600_000 });
  x.midnightProvider.submitTx = async (tx: any) => { if (!lose) return submit(tx); edit(io, (y) => { y.mempool[tx.id] = true; }); throw new TypeError('Failed to fetch'); };
  const s = await d.open({}, { opts: { providers: x } } as any), c = await fresh(s); assert.equal((await c.vote(1n)).sendAgain, false); const e = (await d.journal.list()).entries[0]; assert.ok(e.tx); assert.equal(JSON.parse(Buffer.from(e.tx!, 'hex').toString()).ttl, Date.parse(e.ttl!), 'the later one, in the same write as its bytes');
  edit(io, (y) => { y.chainTime += 13 * 60_000; }); lose = false; const two = await c.vote(1n); block(io); await s.recover(); assert.deepEqual([landed(io).length, await votes(s)], [1, 1], `${said(two)} ${two.advice?.text}`); s.stop();
});
test('I903: a server that gives it more time and sends it, and whose answer is lost: with payerTtlMs the press is held for as long as the server can have given, a call as a deployment; without it, as before', async () => {
  const late = (io: any) => { edit(io, (y: any) => { for (const id of Object.keys(y.mempool)) y.landed[id] = Object.keys(y.landed).length + 1; y.mempool = {}; }); };
  for (const what of ['call', 'deploy'] as const) for (const said_ of [true, false]) {
    const w = world('waits, no answer'), s = await w.open({ opts: said_ ? { payerTtlMs: 3_600_000 } : {} }), c = what === 'call' ? await fresh(s) : null, press = (): Promise<any> => (c ? c.vote(1n) : s.deploy(DEPLOY)); await press();
    edit(w.io, (y) => { y.chainTime += 30 * 60_000; }); w.how = 'lands'; if (said_) { const two = await press(); assert.equal(two.sendAgain, false, two.advice?.text); assert.equal(w.asked, 1, `${what}: nobody is asked for a second one`); late(w.io); await s.recover(); assert.equal(landed(w.io).length, 1); } else { await press(); assert.equal(w.asked, 2, `${what}: the time it had is over`); }
    s.stop();
  }
  const e = await world().open({ opts: { payerTtlMs: -1 } }).then(() => null, (x) => x); assert.match(String(e), /payerTtlMs/);
});
test('the person says no after the press has ended with "checking": the row says so, and the next press goes at once', async () => {
  const io = memoryWorld(), d = new Device(io), x: any = fakeProviders(io); let n = 0, no!: (e: unknown) => void; x.walletProvider.balanceTx = async (tx: any) => (++n === 1 ? new Promise((_, r) => { no = r; }) : tx);
  const s = await d.open({}, { opts: { providers: x } } as any), c = await fresh(s), one = await c.vote(1n); assert.deepEqual([one.status, one.sendAgain], ['waiting', false]);
  no(Object.assign(new Error('closed'), { type: 'DAppConnectorAPIError', code: 'Rejected' })); await wait(100); const rows = await s.recover(); assert.deepEqual(rows.map((r: any) => [r.advice.code, r.sendAgain]), [['wallet-refused', true]]);
  const two = await c.vote(1n); assert.equal(said(two), 'ok', two.advice?.text); assert.deepEqual([landed(io).length, await votes(s), n], [1, 1, 2]); s.stop();
});
test('I536 whoever pays says "not enough" after the press has ended with "checking": the next press goes at once, or says "not enough" itself; it is not held until the time is over', async () => {
  const poor = [Object.assign(new Error('could not balance dust'), { _tag: 'Wallet.InsufficientFunds' }), Object.assign(new Error('no DUST'), { type: 'DAppConnectorAPIError', code: 'InsufficientFunds' })];
  for (const err of poor) for (const still of [false, true]) {
    const io = memoryWorld(), d = new Device(io), x: any = fakeProviders(io); let n = 0, no!: (e: unknown) => void; x.walletProvider.balanceTx = async (tx: any) => { if (++n === 1) return new Promise((_, r) => { no = r; }); if (still) throw err; return tx; };
    const s = await d.open({}, { opts: { providers: x } } as any), c = await fresh(s), one = await c.vote(1n); assert.deepEqual([one.status, one.sendAgain], ['waiting', false]); no(err); await wait(100); assert.deepEqual((await s.recover()).map((r: any) => r.sendAgain), [true]);
    const two = await c.vote(1n); assert.equal(still ? two.advice?.code : said(two), still ? 'not-enough-funds' : 'ok', two.advice?.text); assert.deepEqual([landed(io).length, await votes(s), n], still ? [0, 0, 2] : [1, 1, 2]); s.stop();
  }
});
test('an answer that is no clear no: "checking", and the developer is told once of onlyBalances', async () => {
  const io = memoryWorld(), d = new Device(io), x: any = fakeProviders(io); x.walletProvider.balanceTx = async () => { throw Object.assign(new Error('locked'), { type: 'DAppConnectorAPIError', code: 'InternalError' }); };
  const s = await d.open({}, { opts: { providers: x } } as any), c = await fresh(s), r = await c.vote(1n); assert.deepEqual([r.status, r.sendAgain], ['waiting', false]); assert.doesNotMatch(r.advice.text, /not sent|nothing was sent|has not answered/i); s.stop();
  await wait(5); assert.equal(warned.length, 1, warned.join()); assert.match(warned[0], /onlyBalances/);
});
/** The connection is lost while the wallet works: it still pays, the submit ends with an error, and nothing answers until it is back. ttl: what the payer makes of the time. */
async function cutWhilePaying(o: { mark?: true; ttl?: (t: number) => number } = {}) {
  const io = memoryWorld(), d = new Device(io), x: any = fakeProviders(io), submit = x.midnightProvider.submitTx, sent: { tx: string; no: boolean }[] = [], w = { io, d, sent, no: undefined as unknown };
  const pays = async (tx: any) => { if (!sent.length) edit(io, (y) => { y.offline = true; }); return o.ttl ? { ...tx, ttl: o.ttl(tx.ttl) } : tx; }; x.walletProvider.balanceTx = o.mark ? onlyBalances(pays) : pays;
  x.midnightProvider.submitTx = async (tx: any) => { const no = io.read().offline || w.no !== undefined; sent.push({ tx: JSON.stringify(tx), no }); if (no) throw w.no ?? new Error('Transaction submission error'); return submit(tx); };
  const s = await d.open({}, { opts: { providers: x } } as any), c = await fresh(s), r = await c.vote(1n); assert.deepEqual([r.ok, r.sendAgain], [false, false], r.advice?.text); assert.doesNotMatch(r.advice.text, /not sent|nothing was sent/i);
  return { ...w, w, s, c, entry: async () => (await d.journal.list()).entries[0], back: () => edit(io, (y) => { y.offline = false; }) };
}
const SOONER = (t: number) => t - 480_000; // the wallet gives what it pays two minutes, the transaction had ten
test('I510: cut off while the wallet pays, and the submit ends with an error: once the chain answers again the same bytes go by themselves, once, also where the wallet gave it less time', async () => {
  for (const mark of [undefined, true] as const) for (const ttl of [undefined, SOONER]) {
    const x = await cutWhilePaying({ mark, ttl }), e = (await x.entry())!, name = `${mark ? 'marked' : 'unmarked'}, ${ttl ? 'less time' : 'the same time'}`; assert.ok(e.tx, `${name}: its bytes are journaled`); assert.equal(x.sent.length, 1, name);
    await x.s.recover(); assert.equal(x.sent.length, 1, `${name}: nothing goes while the chain does not answer`); x.back(); await x.s.recover();
    assert.deepEqual([x.sent.length, x.sent[1]?.tx, landed(x.io).length], [2, x.sent[0].tx, 1], name); await x.s.recover(); assert.deepEqual([await votes(x.s), x.sent.length], [1, 2], name); x.s.stop();
  }
});
test('I510: past the time of those bytes nobody sends them, and the request is held as long as before: until its own time is over', async () => {
  const x = await cutWhilePaying({ ttl: SOONER }); edit(x.io, (y) => { y.offline = false; y.chainTime += 130_000; }); await x.s.recover(); assert.equal((await x.c.vote(1n)).sendAgain, false); assert.equal(x.sent.length, 1); assert.equal((await x.d.journal.list()).entries.length, 1);
  edit(x.io, (y) => { y.chainTime += 500_000; }); assert.equal(said(await x.c.vote(1n)), 'ok'); assert.deepEqual([x.sent.length, landed(x.io).length, await votes(x.s)], [2, 1, 1]); x.s.stop();
});
test('I510: the wallet says no to those bytes: they do not go by themselves; the same press sends them while they can land, and nobody is told to press for them after that', async () => {
  const no = Object.assign(new Error('no'), { type: 'DAppConnectorAPIError', code: 'Rejected' });
  { const x = await cutWhilePaying({ ttl: SOONER }); x.back(); x.w.no = no; await x.s.recover(); await wait(50); const n = x.sent.length; assert.equal(n, 2); for (let i = 0; i < 3; i++) await x.s.recover(); assert.equal(x.sent.length, n, 'not by itself');
    x.w.no = undefined; await x.c.vote(1n); await x.s.recover(); assert.deepEqual([x.sent.length, x.sent[n].tx, landed(x.io).length], [n + 1, x.sent[0].tx, 1]); x.s.stop(); }
  const x = await cutWhilePaying({ ttl: SOONER }); x.back(); x.w.no = no; await x.s.recover(); await wait(50); x.w.no = undefined; edit(x.io, (y) => { y.chainTime += 130_000; }); const rows: any[] = await x.s.recover();
  assert.ok(rows.every((r) => r.reason !== 'hand-over-refused' && !r.sendAgain), JSON.stringify(rows.map((r) => [r.advice.code, r.advice.text]))); await x.c.vote(1n); assert.equal(landed(x.io).length, 0); x.s.stop();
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
test('I525: replaceAuthority(): whoever pays gives it more time: its key is kept that long; it comes back when nobody keeps its key any more: it does not go', async () => {
  for (const late of [false, true]) {
    const io = memoryWorld(), d = new Device(io), x: any = fakeProviders(io), chain = new Contracts(io); let back: Promise<void> | undefined, free = () => {}, more = 0; x.walletProvider.balanceTx = async (tx: any) => { await back; return { ...tx, ttl: tx.ttl + more }; };
    const s = await d.open({}, { authority: chain.tools({ sent: 'waits' }), opts: { providers: x } } as any), made: any = await s.deploy(DEPLOY); assert.ok(made.ok, made.advice?.text); const a = made.contractAddress; chain.at.set(a, { key: nameOf(await s.vault.getSigningKey(a)), counter: 0n });
    edit(io, (y) => { y.landOnSubmit = false; }); if (late) back = new Promise<void>((r) => { free = r; }); more = 3_600_000;
    const r: any = await s.replaceAuthority({ compiledContract: DEPLOY.compiledContract, contractAddress: a }); assert.deepEqual([r.ok, r.sendAgain], [false, false], r.advice?.text); assert.equal(Object.keys(io.read().mempool).length, late ? 0 : 1);
    edit(io, (y) => { y.chainTime += 13 * 60_000; }); const now = await s.recover(); if (!late) assert.deepEqual(now.filter((r: any) => r.authority).map((r: any) => r.advice.code), ['authority-checking'], 'it has the longer time: nobody says that it is over'); await wait(20); free(); await wait(20); if (late) assert.deepEqual(io.read().mempool, {}, 'it went when nobody kept its key any more');
    block(io); await s.recover(); assert.equal(nameOf(await s.vault.getSigningKey(a)), chain.now(a).key, 'nobody has the key of the contract'); assert.equal(chain.now(a).counter, late ? 0n : 1n); s.stop();
  }
});
/** A device with one contract whose payer, asked for a key change, gives it `more` time, sends it by itself and never answers. */
async function longer(more: number, o: any = {}) {
  const io = memoryWorld(), d = new Device(io), x: any = fakeProviders(io), chain = new Contracts(io), rows: any[] = [], w = { io, d, chain, rows, asked: 0, silent: false, long: more }; x.walletProvider.balanceTx = async (tx: any) => { w.asked++; if (!w.silent) return tx; edit(io, (y) => { y.mempool[tx.id] = true; }); await new Promise(() => {}); };
  const opts = { authority: chain.tools({ sent: 'waits' }), ...o, opts: { providers: x, onChange: (rs: any[]) => { rows.push(...rs.filter((r) => r.authority)); } }, timing: { waitMs: 60, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 1 } } as any, s: any = await d.open({}, opts), made: any = await s.deploy(DEPLOY); assert.ok(made.ok, made.advice?.text);
  const a = made.contractAddress, first = await s.vault.getSigningKey(a); chain.at.set(a, { key: nameOf(first), counter: 0n }); w.silent = true;
  const notes = async (of = s) => (await Promise.all((await of.vault.list()).entries.filter((e: any) => e.privateStateId.startsWith(NEXT_KEY)).map((e: any) => of.vault.forContract(a).get(e.privateStateId)))).filter(Boolean);
  return { ...w, w, s, a, first, opts, notes, press: (of = s, signingKey?: unknown): Promise<any> => of.replaceAuthority({ compiledContract: DEPLOY.compiledContract, contractAddress: a, ...(signingKey ? { signingKey } : {}) }), has: async (of = s) => nameOf(await of.vault.getSigningKey(a)) === chain.now(a).key };
}
const past = (io: any, ms = 13 * 60_000) => edit(io, (y) => { y.chainTime += ms; }), codes = (rs: any[]) => rs.filter((r) => r.authority).map((r) => r.advice.code);
/** What is told by the page itself, or by its watch. */ const heard = async (w: { rows: any[] }, s: any) => { w.rows.length = 0; const rs = await s.recover(); await wait(20); return codes([...rs, ...w.rows]); };
test('I531: whoever pays gives the key change more time, sends it by itself and never answers: "not replaced" is said once, its key stays, and is in place when it lands after all', async () => {
  for (const then of ['open', 'opened again', 'pressed again', 'another device'] as const) {
    const w = await longer(3_600_000), r = await w.press(); assert.equal(r.advice.code, 'authority-checking', r.advice.text); past(w.io); assert.deepEqual(await heard(w, w.s), ['authority-not-replaced']); assert.deepEqual(await heard(w, w.s), [], 'said once');
    assert.equal((await w.notes()).length, 1, 'its key was thrown away while the contract can still take it'); let s = w.s;
    if (then === 'opened again') { w.s.stop(); s = await (await w.d.died()).open({}, w.opts); assert.deepEqual(codes(s.recovered), [], 'said once, also after the page was closed'); }
    if (then === 'another device') { const b = await w.s.makeBackup(); assert.ok(b.ok); w.s.stop(); s = await new Device(w.io).open({}, w.opts); const x = await s.restoreBackup(b.file, b.code); assert.ok(x.ok, x.advice?.text); await wait(20); await s.recover(); await wait(20); assert.equal((await w.notes(s)).length, 1); }
    block(w.io); const asked = w.w.asked;
    if (then === 'pressed again') { assert.equal((await w.press(s)).advice.code, 'authority-replaced'); assert.equal(w.w.asked, asked, 'nothing more is sent'); } else { const c = await heard(w, s); assert.deepEqual(c, ['authority-replaced'], then); }
    assert.ok(await w.has(s), `${then}: nobody has the key of the contract`); await wait(20); assert.deepEqual(await w.notes(s), []); s.stop();
  }
});
test('I531: a note is taken away once the count of the contract has passed the one it was signed for, and the same new key is used until then', async () => {
  const w = await longer(3_600_000); for (let i = 0; i < 4; i++) { await w.press(); past(w.io); assert.deepEqual(await heard(w, w.s), ['authority-not-replaced'], `press ${i}`); const l = await w.notes(); assert.equal(l.length, 1, 'one key, not one a press'); assert.equal(l[0].txIds.length, 1, 'what was told is not looked for again'); }
  w.chain.other(w.a); assert.deepEqual(await heard(w, w.s), []); await wait(20); assert.deepEqual(await w.notes(), [], 'none of them can land any more'); assert.deepEqual(await w.s.vault.getSigningKey(w.a), w.first); w.s.stop();
});
test('I531: another key is given at the next press: whichever of the two lands is on the device', async () => {
  for (const which of [0, 1]) {
    const w = await longer(3_600_000); await w.press(w.s, drawKey()); past(w.io); await heard(w, w.s); const n = Object.keys(w.io.read().mempool)[0]; w.s.stop(); const s = await (await w.d.died()).open({}, w.opts); await w.press(s, drawKey()); assert.equal((await w.notes(s)).length, 2); assert.equal(Object.keys(w.io.read().mempool).length, 2);
    const id = which ? Object.keys(w.io.read().mempool).find((x) => x !== n)! : n; edit(w.io, (x) => { x.landed[id] = 999; }); await heard(w, s); assert.ok(await w.has(s), 'nobody has the key of the contract'); await wait(20); assert.deepEqual(await w.notes(s), []); s.stop();
  }
});
test('I532: a key whose end was told holds nothing up: no row, also when the chain cannot be read; the next press goes', async () => {
  const w = await longer(3_600_000); await w.press(); past(w.io); await heard(w, w.s); edit(w.io, (x) => { x.offline = true; }); assert.deepEqual(await heard(w, w.s), []); assert.equal((await w.press()).advice.code, 'network-down'); edit(w.io, (x) => { x.offline = false; });
  w.s.stop(); const s = await (await w.d.died()).open({}, w.opts); w.w.silent = false; edit(w.io, (x) => { x.landOnSubmit = true; }); const r = await w.press(s); assert.equal(r.advice.code, 'authority-replaced'); assert.ok(await w.has(s)); s.stop();
});
test('cancel: a server that was asked cannot be stopped, and nobody says that it was', async () => {
  const w = world('lands, never answers'), s = await w.open(), c = await fresh(s), p = c.vote(1n); await until('it was asked', () => w.asked === 1);
  for (const x of await s.recover()) assert.equal(x.cancel, undefined, 'no button that would stop it'); assert.equal(said(await p), 'ok'); assert.equal(await votes(s), 1); s.stop();
});

let n = 0; for (const [name, fn] of tests) { if (process.argv[2] && !name.includes(process.argv[2])) continue; try { await fn(); } catch (e) { console.error(`FAILED ${name}`); throw e; } n++; console.log(`ok ${name.startsWith("I510") ? "" : "I460 "}${name}`); }
console.log(`balance unit: ${n} ok`); process.exit(0);
