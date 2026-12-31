// `once` (start/once.ts, INVARIANTS I70-I72): the id is the one compact/once.compact computes, the ledger is looked at before anything is
// proved and after a call failed, and only the ledger says "done". Two devices share one fake chain with the contract's rule: an
// id is taken once, and a transaction whose id is taken fails in its block. Real chain: test/devnet/once.ts.
//   node test/once.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { CompactTypeBytes, CompactTypeVector, persistentHash } from '@midnightntwrk/midnight-js-protocol/v9/compact-runtime';
import { CallCancelledError, NotSentError } from '../src/browser.ts';
import { SAY, textOf } from '../start/advice.ts';
import { startCallGuard, type JoinSpec } from '../start/index.ts';
import { createOnce, newOnceSecret, onceId, OnceConfigError, type OnceSpec } from '../start/once.ts';
import { ADDR, PSID, PW, edit, fakeProviders, memoryWorld, type Hooks } from './start.fixture.ts';
import { Device, block, chainOf, expire, landed, pageLiveness, sdkOf, sent } from './deploy.fixture.ts';

let passed = 0; const ok = (msg: string) => { passed++; console.log(`ok ${msg}`); };
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex'), pad = (s: string) => { const b = new Uint8Array(32); b.set(new TextEncoder().encode(s)); return b; };
const SECRET = newOnceSecret(), byName: OnceSpec['circuits'][string] = ({ args, privateState }) => ({ secret: privateState?.key ?? args[1], name: args[0] });
const compiledContract = { name: 'Claims' };

{ // the id
  const id = await onceId(ADDR, { secret: SECRET, name: 'claim' });
  assert.equal(hex(id), hex(persistentHash(new CompactTypeVector(4, new CompactTypeBytes(32)), [pad('call-guard:once:v1'), new Uint8Array(32).fill(0xa1), SECRET, pad('claim')])));
  assert.equal(hex(id), hex(await onceId(ADDR.toUpperCase(), { secret: SECRET, name: pad('claim') })));
  const others = [await onceId(ADDR, { secret: SECRET, name: 'claim2' }), await onceId('b2'.repeat(32), { secret: SECRET, name: 'claim' }), await onceId(ADDR, { secret: newOnceSecret(), name: 'claim' })];
  assert.equal(new Set([id, ...others].map(hex)).size, 4);
  for (const secret of [new Uint8Array(31), new Uint8Array(33), new Uint8Array(0), new Uint8Array(32), 'ab'.repeat(32), undefined, null, [...SECRET]] as any[]) await assert.rejects(onceId(ADDR, { secret, name: 'claim' }), (e: any) => e instanceof OnceConfigError && !e.message.includes(hex(SECRET)));
  for (const name of ['', '가'.repeat(11), new Uint8Array(5), 7] as any[]) await assert.rejects(onceId(ADDR, { secret: SECRET, name }), OnceConfigError);
  ok('the id is the persistentHash of the domain, the address, the secret and the name; another name, contract or secret is another id; a secret that is not 32 random bytes and a name that does not fit are refused');
}

/** Devices on one chain and one contract. */
function world() {
  const io = memoryWorld(), began = Date.now(), base = chainOf(io), wrote = new Map<string, string>(), set = { down: false, rule: true, reads: 0, /** The list of transactions is behind the ledger until then (performance.now()). */ behind: 0, /** The next head comes right after the ledger showed something: that much later (I515: a look at the chain counts from then on). */ next: 0 };
  edit(io, (q) => { q.chainTime = began; });
  const order = () => Object.entries(io.read().landed).sort((a, b) => a[1] - b[1]).map(([id]) => id);
  /** The transactions that did it: with the contract's rule the first one of each id. */
  const did = () => order().filter((x, i, all) => !set.rule || all.findIndex((y) => wrote.get(y) === wrote.get(x)) === i);
  const ids = () => new Set(did().map((x) => wrote.get(x)!));
  const chain = { ...base, observe: async (t: string[]) => { const a = await base.observe(t); if (performance.now() < set.behind) return { ...a, time: new Date(began - 1_000), found: null }; a.time = new Date(a.time.getTime() + Date.now() - began + set.next); /* (a chain that is not behind has a block of now) */ return a.found && !did().includes(a.found.txId) ? { ...a, found: { ...a.found, status: 'FailFallible' as const } } : a; } };
  const queryContractState = async (_address: string) => { set.reads++; if (set.down) throw new Error('fetch failed'); if (ids().size) set.next += 13_000; return { contractState: { deserialize: () => ({ data: { ids: ids() } }) } }; };
  const once: OnceSpec = { ledger: (state) => ({ onceUsed: { member: (id) => state.ids.has(hex(id)) } }), circuits: { claim: byName } };
  /** A page on a device. late: runs while the circuit is built, after the ledger was looked at. wrong: the circuit writes another id than the page names. */
  async function page(d: Device, spec: Partial<JoinSpec> & { state?: any } = {}, hooks: Hooks & { late?: () => void; wrong?: boolean; settleMs?: number } = {}, lang: 'ko' | 'en' = 'en') {
    const sdk = sdkOf(io, hooks), n = { built: 0, proved: 0 }, told: string[] = [];
    const own = { ...sdk,
      async createUnprovenCallTx(p: any, o: any) {
        n.built++; hooks.late?.();
        const r = await byName({ args: o.args, privateState: 'privateStateId' in o ? await p.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId) : undefined });
        const id = hex(await onceId(o.contractAddress, hooks.wrong ? { ...r, name: 'other' } : r));
        if (set.rule && ids().has(id)) throw new Error('failed assert: some words'); // its text never says what it was about
        const u = await sdk.createUnprovenCallTx(p, o); wrote.set(u.private.unprovenTx.id, id);
        return { ...u, public: { nextContractState: { ids: new Set([...ids(), id]) } } };
      },
      async submitTxAsync(p: any, o: any) { n.proved++; return sdk.submitTxAsync(p, o); } };
    const find = async (_p: any, o: any) => ({ era: 'v9', contractAddress: o.contractAddress, callTx: { claim: async () => {}, other: async () => {} }, deployTxData: { public: { contractAddress: o.contractAddress } } });
    const cg = await startCallGuard({ backup: 'remind', providers: { ...fakeProviders(io, hooks), publicDataProvider: { queryContractState } }, name: 'unit-dapp', indexerUri: 'http://indexer.test/api/v4/graphql', lang, onChange: (rs) => { for (const r of rs) told.push(r.advice.code); } },
      { journal: d.journal, deployJournal: d.deploys, liveness: pageLiveness(d.locks), locks: d.locks, levelFactory: () => d.level, password: () => PW, chain, sdk: own as any, find, timing: { waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: hooks.settleMs ?? 5, contractWaitMs: 0 } });
    const { state, ...more } = spec, js: JoinSpec = { contractAddress: ADDR, compiledContract, once, ...(state === undefined ? {} : { privateStateId: PSID }), ...more };
    if (js.once === undefined) delete js.once;
    const j = await cg.joinAsNew(js, state); assert.ok(j.ok, j.ok ? '' : String((j.error as any)?.stack));
    return { cg, n, told, hooks, call: j.contract.callTx, claim: (...a: unknown[]) => j.contract.callTx.claim(...a) as Promise<any>, held: () => cg.vault.forContract(ADDR).get(PSID) as Promise<any> };
  }
  return { io, page, once, set, wrote, did, chain };
}
const NEXT = (cur: any) => ({ ...cur, votes: (cur.votes ?? 0) + 1 }), STATE = { key: SECRET, votes: 0 };
const elsewhere = (r: any, plain: boolean, lang: 'ko' | 'en' = 'en') => { assert.deepEqual([r.ok, r.status, r.sendAgain, r.advice?.kind, r.advice?.code, r.advice?.text], [false, 'already-done', false, 'show', 'done-elsewhere', plain ? SAY.donePlain[lang] : textOf('done-elsewhere', lang)], String(r.error?.stack)); assert.ok(![r.advice.text, String(r.error.message), String(r.error.cause)].join().includes(hex(SECRET))); };

for (const plain of [false, true]) for (const lang of ['ko', 'en'] as const) {
  const state = plain ? undefined : STATE, args = plain ? ['claim', SECRET] : ['claim'], w = world();
  const a = await w.page(new Device(w.io), { state }, { nextState: plain ? undefined : NEXT }, lang), b = await w.page(new Device(w.io), { state }, { nextState: plain ? undefined : NEXT }, lang);
  const r = await a.claim(...args); assert.ok(r.ok, r.advice?.text); assert.equal(sent(w.io).length, 1);
  elsewhere(await b.claim(...args), plain, lang); assert.deepEqual([b.n.built, b.n.proved, sent(w.io).length], [0, 0, 1], 'nothing was built, proved or sent'); assert.equal((await b.cg.guard.pending()).entries.length, 0);
  if (!plain) assert.deepEqual([(await a.held()).votes, (await b.held()).votes], [1, 0]);
  // another name is another request, and a circuit that is not named is not looked at
  const other = await b.claim('claim 2', ...args.slice(1)); assert.ok(other.ok); const reads = w.set.reads; assert.ok((await b.call.other('x', SECRET)).ok); assert.equal(w.set.reads, reads);
  a.cg.stop(); b.cg.stop();
}
ok('another device pressed it before: nothing is built, proved or sent, and it says so (with and without private state, ko and en); another name goes, and other circuits are not looked up');

{ // the control, and both at once
  const w = world(), a = await w.page(new Device(w.io), { state: STATE, once: undefined }, { nextState: NEXT }); w.set.rule = false; const b = await w.page(new Device(w.io), { state: STATE, once: undefined }, { nextState: NEXT });
  assert.ok((await a.claim('claim')).ok && (await b.claim('claim')).ok); assert.equal(w.did().length, 2); a.cg.stop(); b.cg.stop();
  for (const plain of [false, true]) {
    const v = world(), state = plain ? undefined : STATE, args = plain ? ['claim', SECRET] : ['claim'], go: (() => void)[] = [], both = new Promise<void>((r) => { go.push(r); }); let n = 0;
    const hooks = (): Hooks => ({ ...(plain ? {} : { nextState: NEXT }), asked: () => { if (++n === 2) go[0](); }, balance: both });
    const x = await v.page(new Device(v.io), { state }, hooks()), y = await v.page(new Device(v.io), { state }, hooks());
    const rs = await Promise.all([x.claim(...args), y.claim(...args)]), won = rs[0].ok ? x : y, lost = rs[0].ok ? y : x;
    assert.equal(rs.filter((r) => r.ok).length, 1); elsewhere(rs.find((r) => !r.ok), plain); assert.deepEqual([landed(v.io).length, v.did().length], [2, 1]);
    assert.equal((await lost.cg.guard.pending()).entries.length, 0, 'the refused one leaves nothing for a person to decide'); assert.deepEqual(await lost.cg.recover(), []);
    if (!plain) assert.deepEqual([(await won.held()).votes, (await lost.held()).votes], [1, 0]);
    elsewhere(await lost.claim(...args), plain); assert.equal(sent(v.io).length, 2); x.cg.stop(); y.cg.stop();
  }
  ok('two devices at once: without once() both are done (the control); with it one is, the other says done elsewhere, keeps its state and has nothing left open');
}
{ // this device's own: I50 speaks first, and a cut-off one that lost is told when it is pressed again
  const w = world(), hooks: Hooks = { nextState: NEXT }, d = new Device(w.io); edit(w.io, (q) => { q.landOnSubmit = false; });
  const a = await w.page(d, { state: STATE }, hooks); assert.equal((await a.claim('claim')).advice.code, 'checking'); a.cg.stop(); block(w.io);
  const d2 = await d.died(), b = await w.page(d2, { state: STATE }, hooks); const r = await b.claim('claim'); assert.deepEqual([r.status, r.advice.code, r.advice.text, b.n.built], ['already-done', 'saved', SAY.earlierLandedHeld.en, 0]); assert.equal((await b.held()).votes, 1);
  elsewhere(await b.claim('claim'), false); assert.equal(sent(w.io).length, 1); b.cg.stop();

  const v = world(), e = new Device(v.io), f = await v.page(new Device(v.io), { state: STATE }, { nextState: NEXT }); edit(v.io, (q) => { q.landOnSubmit = false; });
  const c = await v.page(e, { state: STATE }, { nextState: NEXT }); assert.equal((await c.claim('claim')).advice.code, 'checking'); c.cg.stop();
  const [mine] = sent(v.io); edit(v.io, (q) => { q.landOnSubmit = true; }); // the other device was built before it, and gets there first
  v.wrote.set('ff'.repeat(32), v.wrote.get(mine)!); edit(v.io, (q) => { q.landed['ff'.repeat(32)] = 1; delete q.mempool[mine]; q.landed[mine] = 2; });
  const g = await v.page(await e.died(), { state: STATE }, { nextState: NEXT }); elsewhere(await g.claim('claim'), false); assert.equal((await g.cg.guard.pending()).entries.length, 0); assert.equal((await g.held()).votes, 0); f.cg.stop(); g.cg.stop();
  ok('a request of this very device that landed unheard is still "already-done" with its result; one that was cut off and lost to another device is told so when it is pressed again, and nothing of it is left');
}
{ // not on chain yet, and somebody else's is
  const w = world(), a = await w.page(new Device(w.io), { state: STATE }, { nextState: NEXT }); edit(w.io, (q) => { q.landOnSubmit = false; });
  a.hooks.afterSubmit = (tx) => { w.wrote.set('ee'.repeat(32), w.wrote.get(tx)!); edit(w.io, (q) => { q.landed['ee'.repeat(32)] = 1; }); };
  elsewhere(await a.claim('claim'), false); assert.equal((await a.cg.guard.pending()).entries.length, 1, 'kept until its TTL'); let more = 0; a.hooks.afterSubmit = () => { more++; }; elsewhere(await a.claim('claim'), false); delete a.hooks.afterSubmit; assert.equal(more, 0, 'pressed again: its own open transaction is not handed over once more'); assert.equal(sent(w.io).filter((x) => x !== 'ee'.repeat(32)).length, 1);
  expire(w.io); assert.equal((await a.cg.recover())[0].outcome, 'dropped'); assert.equal((await a.held()).votes, 0); a.cg.stop();
  ok('sent, not in a block, and done by another device meanwhile: done elsewhere at once, its record goes after its TTL');
}
for (const whose of ['another device', 'this one', 'nobody']) { // the node refuses the second of two at its door, before the first is in a block (devnet: 1010, 13 s early)
  const w = world(), a = await w.page(new Device(w.io), { state: STATE }, { nextState: NEXT, settleMs: whose === 'nobody' ? 20 : 2_000 }); edit(w.io, (q) => { q.landOnSubmit = false; });
  a.hooks.afterSubmit = (tx) => { setTimeout(() => { if (whose === 'another device') w.wrote.set('ee'.repeat(32), w.wrote.get(tx)!); if (whose !== 'nobody') edit(w.io, (q) => { q.landed[whose === 'this one' ? tx : 'ee'.repeat(32)] = 1; }); }, 60); throw new Error('1010: Invalid Transaction: Custom error: 104'); };
  const r = await a.claim('claim'); delete a.hooks.afterSubmit; await new Promise((x) => setTimeout(x, 100));
  if (whose === 'another device') {
    elsewhere(r, false); let n = 0; a.hooks.afterSubmit = () => { n++; }; elsewhere(await a.claim('claim'), false); delete a.hooks.afterSubmit; assert.equal(n, 0, 'pressed again: its own open transaction is not handed over once more'); const row = (await a.cg.recover())[0]; assert.deepEqual([row.outcome, row.advice.code, row.sendAgain], ['pending', 'done-elsewhere', false], 'never "wait" after it');
    expire(w.io); const end = (await a.cg.recover())[0]; assert.deepEqual([end.outcome, end.advice.code, end.sendAgain], ['dropped', 'done-elsewhere', false], 'never "again" after it'); assert.ok(!a.told.some((x) => x === 'checking' || x === 'did-not-land'), a.told.join());
  } else assert.deepEqual([r.status, r.advice.code], ['refused', 'node-refused']);
  if (whose === 'this one') { assert.equal(a.told.at(-1), 'refused-landed', 'onChange has the last word'); assert.equal((await a.held()).votes, 1); }
  a.cg.stop();
}
ok('the node refused it before the other one is to be seen: the ledger is asked for a while, then done elsewhere, and nothing says "wait" or "again" after it; when it was this very transaction it is saved and told');
for (const how of ['the connection was lost', 'the wallet said it refused']) for (const again of [false, true]) { // I366: the ledger shows what this device did before the list of transactions does
  if (again && how === 'the connection was lost') continue; // (its own record holds the next press)
  const w = world(), a = await w.page(new Device(w.io), { state: STATE }, { nextState: NEXT, settleMs: 5_000 }); edit(w.io, (q) => { q.landOnSubmit = false; }); let tx = ''; const lands = () => { w.set.behind = performance.now() + 300; edit(w.io, (q) => { q.landed[tx] = 1; delete q.mempool[tx]; }); };
  a.hooks.afterSubmit = (id) => { tx = id; if (!again) lands(); throw how.includes('refused') ? Object.assign(new Error('User rejected'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'User rejected' }) : new Error('the connection was lost'); };
  let r = await a.claim('claim'); if (again) { assert.equal(r.status, 'refused'); lands(); r = await a.claim('claim'); } delete a.hooks.afterSubmit;
  assert.notEqual(r.advice?.code, 'done-elsewhere', `${how}, ${again}`); await new Promise((x) => setTimeout(x, 50)); assert.equal((await a.held()).votes, 1, 'its result is saved'); assert.equal(sent(w.io).length, 1); a.cg.stop();
}
ok('I366: the ledger shows a request of this very device before the list of transactions does: nobody hears of another device, and its result is saved (cut off, refused, and refused and pressed again)');
for (const slow of [0, 30_000]) { // I503: the ledger was read at a time of the chain, not of this device: its clock is slow, and the list of transactions is two seconds behind
  const w = world(), began = Date.now(), at = () => new Date(Date.now() + slow), was = w.chain.observe; edit(w.io, (q) => { q.chainTime = began + slow; q.landOnSubmit = false; });
  w.chain.observe = async (t: string[]) => ({ ...await was(t), time: performance.now() < w.set.behind ? new Date(at().getTime() - 2_000) : at() }); (w.chain as any).identity = async () => ({ network: await w.chain.genesis(), height: 9, time: at() });
  const a = await w.page(new Device(w.io), { state: STATE }, { nextState: NEXT, settleMs: 5_000 });
  a.hooks.afterSubmit = (tx) => { w.set.behind = performance.now() + 300; edit(w.io, (q) => { q.landed[tx] = 1; delete q.mempool[tx]; }); throw new Error('the connection was lost'); };
  const r = await a.claim('claim'); assert.notEqual(r.advice?.code, 'done-elsewhere', `${slow}: ${r.advice?.text}`); await new Promise((x) => setTimeout(x, 50)); assert.equal((await a.held()).votes, 1); assert.equal(sent(w.io).length, 1); a.cg.stop();
}
ok('I503: a device whose clock is 30 s slow does not call its own request another device\'s');
for (const [slow, lag] of [[0, 2_000], [30_000, 2_000], [30_000, 10_000]]) { // I515: the same, and every head this page is shown is some seconds old (an indexer shows a block once it is final): the newest one is no time of the ledger either
  const w = world(), began = Date.now(), at = () => new Date(Date.now() + slow - lag), was = w.chain.observe; edit(w.io, (q) => { q.chainTime = began + slow; q.landOnSubmit = false; });
  w.chain.observe = async (t: string[]) => ({ ...await was(t), time: at() }); (w.chain as any).identity = async () => ({ network: await w.chain.genesis(), height: 9, time: at() });
  const a = await w.page(new Device(w.io), { state: STATE }, { nextState: NEXT, settleMs: 5_000 });
  a.hooks.afterSubmit = (tx) => { w.set.behind = performance.now() + 300; edit(w.io, (q) => { q.landed[tx] = 1; delete q.mempool[tx]; }); throw new Error('the connection was lost'); };
  const r = await a.claim('claim'); assert.notEqual(r.advice?.code, 'done-elsewhere', `${slow} ${lag}: ${r.advice?.text}`); await new Promise((x) => setTimeout(x, 50)); assert.equal((await a.held()).votes, 1); assert.equal(sent(w.io).length, 1); a.cg.stop();
}
ok('I515: heads that are 2 or 10 s old and a slow clock: its own request is not called another device\'s');
{ // I516: "another device" was wrong (the list of transactions fell further behind than anybody could tell): once this device has found its own request on the chain, the next press says so, and the one after that too
  const w = world(), began = Date.now(), was = w.chain.observe; edit(w.io, (q) => { q.chainTime = began; q.landOnSubmit = false; }); let lies = true;
  w.chain.observe = async (t: string[]) => { const a = await was(t); return lies ? { ...a, found: null } : a; };
  const a = await w.page(new Device(w.io), { state: STATE }, { nextState: NEXT, settleMs: 200 }); a.hooks.afterSubmit = (tx) => { edit(w.io, (q) => { q.landed[tx] = 1; delete q.mempool[tx]; }); throw new Error('the connection was lost'); };
  assert.equal((await a.claim('claim')).advice.code, 'done-elsewhere'); lies = false; const row = (await a.cg.recover())[0]; assert.deepEqual([row.outcome, row.advice.code, (await a.held()).votes], ['stored', 'saved', 1]);
  const r = await a.claim('claim'); assert.deepEqual([r.status, r.advice.code, r.sendAgain], ['already-done', 'saved', false], r.advice.text); assert.equal(sent(w.io).length, 1); a.cg.stop();
}
ok('I516: found on the chain after all: it is this device\'s own again');
{ // I395: another device is named only when everything this device knows of the request has been answered
  const w = world(), a = await w.page(new Device(w.io), { state: STATE }, { nextState: NEXT, settleMs: 200 }); edit(w.io, (q) => { q.landOnSubmit = false; });
  a.hooks.afterSubmit = (tx) => { w.set.behind = performance.now() + 60_000; edit(w.io, (q) => { q.landed[tx] = 1; delete q.mempool[tx]; }); throw new Error('the connection was lost'); };
  const r = await a.claim('claim'); delete a.hooks.afterSubmit; assert.deepEqual([r.status, r.advice.code], ['waiting', 'checking'], 'its own transaction is still looked for: nobody else is named');
  w.set.behind = 0; const row = (await a.cg.recover())[0]; assert.deepEqual([row.outcome, (await a.held()).votes], ['stored', 1], 'and it is told as its own'); a.cg.stop();

  const v = world(), d = new Device(v.io), b = await v.page(d, { state: STATE }, { nextState: NEXT, settleMs: 200 }); edit(v.io, (q) => { q.landOnSubmit = false; });
  b.hooks.afterSubmit = () => { throw new Error('the connection was lost'); }; assert.equal((await b.claim('claim')).advice.code, 'checking'); delete b.hooks.afterSubmit; block(v.io);
  d.life.on = () => { throw Object.assign(new Error('the disk is full'), { name: 'QuotaExceededError' }); };
  const x = await b.claim('claim'); d.life.on = undefined; assert.deepEqual([x.status, x.sendAgain, x.advice.code, x.advice.text], ['already-done', false, 'done-elsewhere', SAY.doneSomewhere.en], 'done, and it cannot know by whom');
  assert.equal((await b.cg.recover())[0].outcome, 'stored'); assert.equal((await b.held()).votes, 1); b.cg.stop();
}
ok('I395: what this device knows of the request has not been answered: no word of another device, and once it is answered its result is saved');
{ // only the ledger says "done"
  const w = world(), d = new Device(w.io), a = await w.page(d, { state: STATE }, { nextState: NEXT }); w.set.down = true;
  const r = await a.claim('claim'); assert.ok(r.ok, 'an unreadable ledger holds nothing back'); assert.equal(a.n.proved, 1);
  const again = await a.claim('claim'); assert.deepEqual([again.status, again.advice.code], ['not-sent', 'contract-refused'], 'the assert stopped it, the ledger cannot be read: never "done"'); w.set.down = false; elsewhere(await a.claim('claim'), false); a.cg.stop();
  const v = world(), b = await v.page(new Device(v.io), { state: STATE }, { nextState: NEXT, buildThrows: new Error('call-guard: already done') });
  assert.deepEqual((({ status, advice, sendAgain }) => [status, advice.code, sendAgain])(await b.claim('claim')), ['not-sent', 'not-sent', true], 'the words of the assert, and nothing on the ledger'); b.cg.stop();
  const u = world(), c = await u.page(new Device(u.io), { state: STATE }, { nextState: NEXT, late: () => { u.wrote.set('dd'.repeat(32), other!); edit(u.io, (q) => { q.landed['dd'.repeat(32)] = 1; }); } }), other: string | undefined = hex(await onceId(ADDR, { secret: SECRET, name: 'claim' }));
  elsewhere(await c.claim('claim'), false); assert.deepEqual([c.n.built, c.n.proved], [1, 0]); c.cg.stop();
  ok('an unreadable ledger is not "done" and holds nothing back; the words of the assert are not read; one that is done while the circuit is built is found by looking again');
}
{ // the app's mistakes: nothing is sent
  const secrets: any[] = [new Uint8Array(31), undefined, 'x'.repeat(32), new Uint8Array(32)];
  for (const key of secrets) { const w = world(), a = await w.page(new Device(w.io), { state: undefined }); const r = await a.claim('claim', key); assert.deepEqual([r.status, r.advice.code, r.sendAgain, a.n.built, sent(w.io).length], ['not-sent', 'app-bug', false, 0, 0]); assert.equal((await a.cg.guard.pending()).entries.length, 0); a.cg.stop(); }
  const w = world(), hook = { nextState: NEXT, wrong: true }, a = await w.page(new Device(w.io), { state: STATE }, hook); const r = await a.claim('claim'); assert.deepEqual([r.status, r.advice.code, a.n.proved], ['not-sent', 'app-bug', 0]);
  const spec = { contractAddress: ADDR, privateStateId: PSID, compiledContract };
  const b = await a.cg.join({ ...spec, once: { ...w.once, ledger: () => ({}) as any } }); assert.ok(b.ok); assert.equal(((await b.contract.callTx.claim('claim')) as any).advice.code, 'app-bug');
  const t = await a.cg.join({ ...spec, once: { ...w.once, circuits: { claim: () => { throw new Error(`secret ${hex(SECRET)}`); } } } }); assert.ok(t.ok); const x: any = await t.contract.callTx.claim('claim'); assert.equal(x.advice.code, 'app-bug'); assert.ok(!`${x.error.message}${x.error.cause}`.includes(hex(SECRET)));
  await assert.rejects(a.cg.join({ ...spec, once: { circuits: {} } as any }), /once/); await assert.rejects(a.cg.join({ ...spec, once: { ...w.once, circuits: { clam: byName } } }), /no circuit "clam"/); a.cg.stop();
  ok('a secret that is not 32 bytes, a circuit that writes another id than the page names, a ledger without onceUsed, a function that throws: not sent, told as an app error, and no secret in it; a wrong option or circuit name throws at once');
}
{ // I883: the ledger has it, and of an earlier transaction of this device, which the wallet refused, the chain has no word yet
  const id = hex(await onceId(ADDR, { secret: SECRET, name: 'claim' })), c = { contractAddress: ADDR, circuitId: 'claim', args: ['claim', SECRET] }, late = { key: 'k', outcome: 'pending', chainTime: new Date(0).toISOString(), entry: { id: 'earlier' } };
  const once = createOnce({ data: () => ({ queryContractState: async () => ({ contractState: { deserialize: () => ({ data: { ids: new Set([id]) } }) } }) }), state: async () => null, mine: async () => ['earlier'], guard: () => ({ reconcile: async () => [late] as any, resolve: async () => null }), settleMs: 30_000 });
  once.add(c, world().once); const took = async (e: Error) => { const from = performance.now(), said = await once.elsewhere(c, e); return [said, Math.round((performance.now() - from) / 1_000)] as const; };
  const alive = setInterval(() => {}, 60_000), [stopped, ms] = await took(new CallCancelledError({ id: 'this', circuitId: 'claim' })), [other, long] = await took(new NotSentError('call-guard: the circuit failed')); clearInterval(alive);
  assert.equal(stopped, 'unsure'); assert.ok(ms <= 6, `${ms} s after "stop"`); assert.equal(other, 'unsure'); assert.ok(long >= 29, 'any other press asks for as long as before');
  ok('I883: a press that was stopped is over in a few seconds, also where another device has done it meanwhile and the chain is behind');
}
console.log(`${passed} passed`);
