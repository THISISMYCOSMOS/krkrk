// start/deploy.ts (I60-I65) scene by scene, in one process, through the fake world of deploy.fixture.ts.
//   node test/deploy.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { addressBegins } from '../start/account.ts';
import { ADVICE_CODES, SAY, textOf, type Advice } from '../start/advice.ts';
import type { DeployOutcome, Recovery, StartSession } from '../start/index.ts';
import { keyOf, type JournalEntry } from '../src/browser.ts';
import { isDeploymentState } from '../portable/index.ts';
import { memoryLocks, isolatedLocks } from '../vault/locks.ts';
import { fakeFind, type Hooks } from './start.fixture.ts';
import { Device, SPEC, PSID, COIN, block, buildDeploy, clean, edit, emptied, expire, held, landed, memoryWorld, pageLiveness, sdkOf, sent, statuses, type Made, type More } from './deploy.fixture.ts';

let passed = 0; const ok = (msg: string) => { passed++; console.log(`ok ${msg}`); };
const at = (t: string, address: string) => t.replaceAll('{address}', address);
const oneSentence = (a: Advice) => { assert.ok(ADVICE_CODES.includes(a.code)); assert.ok(a.text.length > 10 && !/[\n{}]/.test(a.text), a.text); assert.equal(typeof (a as any).run, a.kind === 'auto' ? 'function' : 'undefined'); };
const everything: unknown[] = [], made: Made[] = []; // all that ever left the start path, and all that must not be in it
type No = Extract<DeployOutcome, { ok: false }>;
const press = async (s: StartSession, spec: object = {}): Promise<DeployOutcome> => { const r = await s.deploy({ ...SPEC, ...spec } as any); everything.push(r); if (!r.ok) oneSentence(r.advice); return r; };
const no = (r: DeployOutcome) => { assert.equal(r.ok, false, JSON.stringify(r)); return r as No; };
const yes = (r: DeployOutcome) => { assert.ok(r.ok, r.ok ? '' : `${r.advice.code}: ${r.advice.text} ${String((r.error as any)?.stack)}`); return r as Extract<DeployOutcome, { ok: true }>; };
const said = (r: DeployOutcome) => { const x = no(r); return [x.status, x.advice.kind, x.advice.code, x.sendAgain]; };
const rows = (l: Recovery[]) => { everything.push(l); return l.map((r) => { oneSentence(r.advice); return [r.outcome, r.advice.kind, r.advice.code, r.sendAgain, r.deployment?.contractAddress, r.deployment?.onChain]; }); };
/** The first pass of a page's own watch is over (it would settle, and tell onChange, what recover() is asked about next). */
const rest = () => new Promise((r) => setTimeout(r, 25));
const world = (later = false) => { const io = memoryWorld(); if (later) edit(io, (w) => { w.landOnSubmit = false; }); const mine: Made[] = []; return { io, d: new Device(io, new Proxy(mine, { get: (t, k) => (k === 'push' ? (m: Made) => { made.push(m); return t.push(m); } : Reflect.get(t, k)) })) }; };
const none = async (s: StartSession, m: Made, what: string) => { assert.deepEqual(await held(s, m.address), { key: null, state: null }, what); assert.ok(!(await s.vault.listSigningKeys()).includes(m.address), what); assert.ok(!(await s.vault.list()).entries.some((e) => e.contractAddress === m.address), what); };
const kept = async (s: StartSession, m: Made) => assert.deepEqual(await held(s, m.address), { key: m.key, state: m.state });

// ---- 1. the whole way, and what is on the device at the moment the bytes go (I60, I62)
{
  const { io, d } = world(), hooks: Hooks = {}; let then: Promise<void> | undefined; const s = await d.open(hooks);
  assert.deepEqual(s.recovered, []);
  hooks.beforeSubmit = () => { then ??= (async () => {
    const [e] = (await d.deploys.list()).entries, m = d.made[0];
    assert.deepEqual([e.phase, e.circuitId, e.contractAddress, e.privateStateId, e.scope, e.txIds, typeof e.ttl, typeof e.tx], ['submitting', '(deploy)', m.address, PSID, COIN, [m.tx], 'string', 'string']);
    assert.ok(isDeploymentState(e.nextPrivateState)); assert.deepEqual([e.nextPrivateState.signingKey, e.nextPrivateState.state], [m.key, m.state]);
    await none(s, m, 'nothing of it is in the vault before the chain shows it (I62)');
  })(); };
  const r = yes(await press(s, { args: ['a', 1n] })), [m] = d.made; await then; assert.ok(then);
  assert.equal(r.contractAddress, m.address); assert.deepEqual(m.state.args, ['a', 1n]); await kept(s, m);
  const c = await r.contract.callTx.vote('yes'); assert.ok(c.ok); assert.equal((await held(s, m.address)).state.votes, 1);
  await emptied(d); assert.equal(d.deploys.m.size + d.journal.m.size, 0, 'nothing is left in either journal');
  s.stop(); const s2 = await (await d.died()).open(); assert.deepEqual(s2.recovered, []); assert.ok((await s2.join({ ...SPEC, contractAddress: m.address })).ok); s2.stop();
  ok('deploy(): address, signing key, first state, tx ids, TTL and bytes are journaled before the bytes go, the vault holds nothing of it until the chain shows it; then both are stored, the contract is joined and nothing is left open');
}

// ---- 1a. I313: what is deployed is what was pressed, whatever the app does with its objects while deploy() waits
{
  const { d } = world(), s = await d.open(), row = [1n], bytes = new Uint8Array([1]), args: unknown[] = [row, bytes], initialPrivateState = { votes: 0, list: ['a'] }, p = press(s, { args, initialPrivateState });
  row[0] = 2n; bytes[0] = 9; args.push('more'); initialPrivateState.votes = 7; initialPrivateState.list.push('b'); yes(await p); const { args: got, votes, list } = d.made[0].state as any;
  assert.deepEqual([got, votes, list], [[[1n], new Uint8Array([1])], 0, ['a']]); s.stop();
  ok('I313: the constructor gets the arguments and the first private state of the moment deploy() was called');
}

// ---- 2. cut off: closed while it is on its way; the next start has the answer, and it is usable at once
for (const lang of ['ko', 'en'] as const) {
  const { io, d } = world(true); const s = await d.open({}, { opts: { lang } }); const r = await press(s), [m] = d.made;
  assert.deepEqual(said(r), ['waiting', 'auto', 'checking', false]); assert.equal(no(r).advice.text, SAY.deployChecking[lang]); assert.equal(no(r).contractAddress, undefined);
  assert.deepEqual(rows(await s.recover()), [['pending', 'auto', 'checking', false, m.address, false]]);
  await none(s, m, 'not on chain yet');
  // join() there would make midnight-js store a key of its own
  const j = await s.join({ ...SPEC, contractAddress: m.address.toUpperCase() }); assert.ok(!j.ok); assert.deepEqual([j.advice.code, j.advice.text], ['checking', SAY.deployChecking[lang]]);
  const n = await s.joinAsNew({ ...SPEC, contractAddress: m.address }, { count: 0 }); assert.ok(!n.ok); assert.equal(n.advice.code, 'checking'); await none(s, m, 'join() stored nothing');
  assert.deepEqual(said(await press(s)), ['waiting', 'auto', 'previous-call-open', false]); assert.equal(no(await press(s, { args: [2] })).advice.text, SAY.deployOpen[lang]); assert.equal(sent(io).length, 1);
  s.stop(); block(io); const d2 = await d.died(), s2 = await d2.open({}, { opts: { lang } });
  assert.deepEqual(rows(s2.recovered), [['stored', 'show', 'deployed', false, m.address, true]]); assert.equal(s2.recovered[0].advice.text, at(textOf('deployed', lang), m.address));
  await kept(s2, m); const j2 = await s2.join({ ...SPEC, contractAddress: m.address }); assert.ok(j2.ok); assert.deepEqual(j2.contract.deployed.deployTxData.private.signingKey, m.key, 'the contract\'s key, not an invented one');
  // I63: not said yet, so shown again at the next start, and the next deploy() is held for it, once, whatever its arguments
  s2.stop(); const d3 = await d2.died(), s3 = await d3.open({}, { opts: { lang } }); assert.deepEqual(rows(s3.recovered), [['stored', 'show', 'deployed', false, m.address, true]]);
  const h = no(await press(s3, { args: ['other'] })); assert.deepEqual([h.status, h.advice.code, h.sendAgain, h.contractAddress, h.advice.text], ['already-done', 'deployed', false, m.address, at(SAY.deployHeldOther[lang], m.address)]);
  assert.equal(sent(io).length, 1); edit(io, (w) => { w.landOnSubmit = true; });
  const again = yes(await press(s3)); assert.notEqual(again.contractAddress, m.address); assert.equal(sent(io).length, 2); s3.stop();
  ok(`cut off and landed (${lang}): told at the next start with the address, key and state stored; join() while it is open stores nothing; the next deploy() waits while it is open, is held once after it landed, and only then deploys one more`);
}
{ // acknowledge() ends it too
  const { io, d } = world(true); const s = await d.open(); await press(s); block(io); const [r] = await s.recover(); assert.equal(typeof r.acknowledge, 'function');
  await r.acknowledge!(); await r.acknowledge!(); assert.deepEqual(await s.recover(), []); edit(io, (w) => { w.landOnSubmit = true; }); yes(await press(s)); assert.equal(sent(io).length, 2); s.stop();
  ok('acknowledge() on the recovery: not shown again, and the next deploy() goes');
}

// ---- 3. it never lands: nothing that looks like a key is left
{
  const { io, d } = world(true); const s = await d.open(); await press(s); const [m] = d.made; s.stop(); expire(io); const d2 = await d.died(), s2 = await d2.open();
  assert.deepEqual(rows(s2.recovered), [['dropped', 'show', 'did-not-land', true, m.address, false]]); assert.equal(s2.recovered[0].advice.text, SAY.deployGone.en);
  await none(s2, m, 'never on chain'); assert.equal(d2.deploys.m.size, 0); assert.ok(!JSON.stringify([...d2.deploys.m, ...d2.journal.m]).includes(m.key.value));
  assert.deepEqual(rows(await s2.recover()), rows(s2.recovered), 'until acknowledged, or the next one is there (I145)'); edit(io, (w) => { w.landOnSubmit = true; }); yes(await press(s2)); assert.deepEqual(await s2.recover(), []); s2.stop();
  ok('a deployment that never lands: told until the next one is there, its key and state are gone from the device, and deploying again goes at once');
}

// ---- 4. the wallet says no
{
  const { io, d } = world(), hooks: Hooks = { refuse: 'before' }; const s = await d.open(hooks); const r = no(await press(s)), [m] = d.made;
  assert.deepEqual([r.status, r.advice.code, r.sendAgain, r.advice.text], ['refused', 'wallet-refused', true, SAY.deployRefused.en]); assert.equal(sent(io).length, 0); await none(s, m, 'refused');
  assert.deepEqual(rows(await s.recover()), [['pending', 'show', 'wallet-refused', true, m.address, false]]);
  hooks.refuse = undefined; const y = yes(await press(s)); assert.equal(sent(io).length, 1);
  const after = await s.recover(); assert.deepEqual(rows(after), [['pending', 'auto', 'checking', false, m.address, false]]); assert.equal(after[0].advice.text, SAY.refusedAside.en, 'a later deployment went past it');
  s.stop(); const s2 = await (await d.died()).open(); assert.equal(s2.recovered[0].advice.text, SAY.refusedAside.en, 'also after a reload'); await rest(); expire(io);
  assert.deepEqual(rows(await s2.recover()), [['dropped', 'show', 'refused-gone', false, m.address, false]]); await kept(s2, { ...d.made[1], address: y.contractAddress }); await none(s2, m, 'refused and gone'); s2.stop();
  ok('refused by the wallet: nothing stored; the next deploy() asks the chain first and goes past it; the refused one ends as "never landed" without an offer to send it again');
}
{ // it had relayed it all the same: the next press is not a second contract
  const { io, d } = world(true), hooks: Hooks = { refuse: 'after-relay' }; const s = await d.open(hooks, { timing: { waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 400 } });
  assert.equal(no(await press(s)).status, 'refused'); const [m] = d.made; hooks.refuse = undefined; setTimeout(() => block(io), 150);
  const t = performance.now(), r = no(await press(s)); assert.deepEqual([r.status, r.advice.code, r.contractAddress, r.sendAgain], ['already-done', 'deployed', m.address, false]); assert.ok(performance.now() - t >= 100);
  assert.deepEqual([sent(io).length, landed(io)], [1, [m.tx]]); assert.equal(d.made.length, 2); await none(s, d.made[1], 'the held one'); await kept(s, m); await emptied(d); assert.equal(d.deploys.m.size, 0); s.stop();
  ok('refused, but the wallet had relayed it: within the settling window the chain is asked again right before the new bytes would go; it is told, and there is one contract');
}
{ // another tab saw it land and told the person while this press was proving: its record is gone, the contract is not (one that is gone on with is under the lock of that press: no other tab can settle it)
  const { io, d } = world(true), timing = { waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 }; let go = () => {};
  const first = await d.open({ refuse: 'after-relay' }); assert.equal(no(await press(first)).status, 'refused'); const [m] = d.made; first.stop();
  const here = await d.open({ prove: new Promise((r) => { go = () => r(undefined); }) }, { timing }), p = press(here); for (let i = 0; d.made.length < 2 && i < 200; i++) await rest(); await rest(); block(io);
  const other = await d.open(), [row] = await other.recover(); assert.equal(row.advice.code, 'deployed'); await row.acknowledge!(); assert.ok(![...d.deploys.m.values()].some((e) => e.contractAddress === m.address)); go();
  const r = no(await p); assert.deepEqual([r.status, r.advice.code, r.contractAddress, r.sendAgain, r.advice.text], ['already-done', 'deployed', m.address, false, at(SAY.deployHeld.en, m.address)]);
  assert.deepEqual([sent(io).length, landed(io)], [1, [m.tx]]); other.stop(); here.stop();
  ok('refused, landed, and told in another tab while this press was proving: one contract, and this press says where it is');
}
{ // the same found at a later start
  const { io, d } = world(true); const s = await d.open({ refuse: 'after-relay' }); await press(s); const [m] = d.made; block(io); s.stop(); const s2 = await (await d.died()).open();
  assert.deepEqual(rows(s2.recovered), [['stored', 'show', 'deployed', false, m.address, true]]); assert.equal(s2.recovered[0].advice.text, at(SAY.deployRefusedLanded.en, m.address)); await kept(s2, m); s2.stop();
  ok('refused and landed after all: told at the next start with its address, key and state stored');
}
{ // the chain cannot be asked about the refused one: nothing new goes
  const { io, d } = world(), hooks: Hooks = { refuse: 'before' }; const s = await d.open(hooks); await press(s); hooks.refuse = undefined;
  const build = buildDeploy(io, d.made); const s2 = await d.open(hooks, { buildDeploy: async (p, o) => { const x = await build(p, o); edit(io, (w) => { w.offline = true; }); return x; } });
  // (the call itself reads the chain first too: whichever it is, it is not sent and says so)
  assert.deepEqual(said(await press(s2)), ['not-sent', 'show', 'network-down', true]); assert.equal(sent(io).length, 0); s2.stop(); edit(io, (w) => { w.offline = false; });
  // and gone only while the new one is being proved: found out right before its bytes would go
  const sdk = sdkOf(io, hooks); const s3 = await d.open(hooks, { sdk: { ...sdk, submitTxAsync: async (p: any, o: any) => { edit(io, (w) => { w.offline = true; }); return sdk.submitTxAsync(p, o); } } as any });
  assert.deepEqual(said(await press(s3)), ['not-sent', 'show', 'network-down', true]); assert.equal(sent(io).length, 0); edit(io, (w) => { w.offline = false; }); for (const m of d.made) await none(s3, m, 'none was sent'); s.stop(); s3.stop();
  ok('the network is gone while the refused one has to be asked about: not sent');
}

{ // taken once, and refused only when the same bytes were sent again: it can be on its way (found by test/deploy.prop.ts)
  const { io, d } = world(true), hooks: Hooks = {}; const s = await d.open(hooks); await press(s); const [m] = d.made; hooks.refuse = 'before';
  for (let i = 0; i < 2; i++) { assert.deepEqual(rows(await s.recover()), [['pending', 'show', 'wallet-refused', true, m.address, false]]); const r = said(await press(s)); assert.deepEqual([r[2], r[3]], ['wallet-refused', true]); }
  hooks.refuse = undefined; const r = await press(s); assert.equal(said(r)[2], 'checking', `${said(r)}`); assert.deepEqual([...new Set(sent(io))], [m.tx], 'another transaction'); block(io); // (I424: the press sends that very one on)
  assert.equal(no(await press(s)).contractAddress, m.address); assert.deepEqual([...new Set(sent(io))], [m.tx]); assert.equal(d.made.length, 1); await kept(s, m); s.stop();
  ok('a wallet that took a deployment and refuses only its second hand-over: a press of deploy() sends that same one on, and makes no new one');
}

// ---- 5. the wallet says nothing
{
  const { io, d } = world(true); const s = await d.open({ answer: new Promise(() => {}) }); const r = no(await press(s)); assert.deepEqual([r.status, r.advice.code, r.advice.text], ['waiting', 'checking', SAY.walletSilent.en]);
  assert.deepEqual(said(await press(s)), ['waiting', 'auto', 'previous-call-open', false]); assert.equal(sent(io).length, 1); block(io);
  assert.deepEqual(rows(await s.recover()), [['stored', 'show', 'deployed', false, d.made[0].address, true]]); await kept(s, d.made[0]); s.stop();
  ok('a wallet that never answers: the chain is asked, a second deploy() waits, and the landing is stored');
}

// ---- 6. two tabs, one page twice
{
  const { io, d } = world(); const a = await d.open(), b = await d.open(); const rs = await Promise.all([press(a), press(b), press(a)]);
  assert.equal(rs.filter((r) => r.ok).length, 1); for (const r of rs) if (!r.ok) assert.deepEqual(said(r), ['waiting', 'auto', 'previous-call-open', false]); assert.equal(sent(io).length, 1); assert.equal(d.made.length, 1);
  const two = await Promise.all([press(a, { privateStateId: 'x' }), press(b, { privateStateId: 'y' })]); assert.ok(two.every((r) => r.ok), 'different private state ids are different deployments'); a.stop(); b.stop();
  ok('deploy() in two tabs and twice in one page: one is sent, the others say that one is running');
}

// ---- 7. accounts and networks
{
  const { io, d } = world(true); let who = COIN; const other = 'd1'.repeat(32), coin = () => who; const s = await d.open({}, { coin });
  who = other; assert.deepEqual(said(await press(s)), ['not-sent', 'show', 'other-account', true]); assert.equal(d.made.length, 0);
  who = COIN; const build = buildDeploy(io, d.made); const s1 = await d.open({}, { coin, buildDeploy: async (p, o) => { const x = await build(p, o); who = other; return x; } });
  const r = no(await press(s1)); assert.deepEqual([r.advice.code, r.advice.text], ['other-account', SAY.accountChanged.en.replace('{account}', addressBegins(COIN, 'undeployed'))]); assert.deepEqual([sent(io).length, d.deploys.m.size], [0, 0], 'changed while it was being proved'); s1.stop();
  who = COIN; await press(s); const m = d.made.at(-1)!; block(io); who = other; s.stop(); const d2 = await d.died(), s2 = await d2.open({}, { coin });
  assert.deepEqual(rows(s2.recovered), [['foreign', 'show', 'other-account', false, m.address, false]]); await none(s2, m, 'the other account'); edit(io, (w) => { w.landOnSubmit = true; });
  const y = yes(await press(s2)); s2.stop(); who = COIN; const s3 = await d2.open({}, { coin }); assert.deepEqual(rows(s3.recovered), [['stored', 'show', 'deployed', false, m.address, true]]); await kept(s3, m); await none(s3, { ...m, address: y.contractAddress }, 'not the first account\'s'); s3.stop();
  ok('another wallet account: not sent when it changed before or while proving; what one account deployed is not stored for, told as done to, or in the way of another, and is settled when the first is back');
}
{
  const { io, d } = world(true); const s = await d.open(); await press(s); const [m] = d.made; block(io); s.stop(); edit(io, (w) => { w.genesis = 'cd'.repeat(32); }); const d2 = await d.died(), s2 = await d2.open({}, { networkId: 'preview' });
  assert.deepEqual(rows(s2.recovered), [['foreign', 'show', 'other-network', false, m.address, false]]); await none(s2, m, 'another network'); const n = d.made.length;
  assert.deepEqual(said(await press(s2)), ['not-sent', 'show', 'store-other-network', false]); assert.equal(d.made.length, n); s2.stop();
  edit(io, (w) => { delete w.genesis; }); const s3 = await (await d2.died()).open(); assert.deepEqual(rows(s3.recovered), [['stored', 'show', 'deployed', false, m.address, true]]); await kept(s3, m); s3.stop();
  ok('another network: nothing is stored or removed, a new deploy() is not built, and it is settled on the first network');
}

// ---- 8. the device cannot write: nothing is sent
for (const [what, when] of [['the journal takes no new entry', 'deploys create reserved'], ['the journal cannot hold the key and the state', 'deploys put built'], ['the journal cannot hold ids and bytes', 'deploys put submitting'], ['the vault cannot write', 'store']] as const) {
  const { io, d } = world(); const s = await d.open(); d.life.on = (x) => { if (x === when) throw Object.assign(new Error('no space'), { name: 'QuotaExceededError' }); };
  assert.deepEqual(said(await press(s)), ['not-sent', 'show', 'storage-full', true], what); assert.equal(sent(io).length, 0, what); d.life.on = undefined; for (const m of d.made) await none(s, m, what);
  yes(await press(s)); assert.equal(sent(io).length, 1); await emptied(d); assert.equal(d.deploys.m.size, 0); s.stop();
}
{ // it lands and the vault refuses then: kept in the journal until it can
  const { io, d } = world(true); const s = await d.open(); await press(s); block(io); d.life.on = (x) => { if (x === 'store') throw Object.assign(new Error('no space'), { name: 'QuotaExceededError' }); };
  const [m] = d.made; assert.deepEqual(rows(await s.recover()), [['offline', 'show', 'storage-full', false, m.address, false]]); d.life.on = undefined; await none(s, m, 'not written');
  assert.deepEqual(rows(await s.recover()), [['stored', 'show', 'deployed', false, m.address, true]]); await kept(s, m); s.stop();
  ok('storage refuses to write: nothing is sent, whichever write it is; a landed one stays journaled until its key and state are stored');
}
{
  const { io, d } = world(); const s = await d.open({}, { deployJournal: undefined }); assert.deepEqual(said(await press(s)), ['not-sent', 'show', 'app-config', false]); assert.equal(sent(io).length + d.made.length, 0); s.stop();
  ok('an environment that gives a journal and no journal for deployments: deploy() sends nothing');
}

// ---- 9. nothing that is stored is replaced (I61)
{
  const { io, d } = world(true); const s = await d.open(); await press(s); const [m] = d.made, wrong = { tag: 'schnorr', value: '99'.repeat(32) }; block(io);
  await s.vault.getSigningKey(m.address as any); await s.vault.setSigningKey(m.address as any, wrong as any); // what findDeployedContract does at such an address
  const r = await s.recover(); assert.deepEqual(rows(r), [['conflict', 'show', 'landed-but-changed', false, m.address, true]]); assert.equal(r[0].advice.text, at(SAY.deployChanged.en, m.address)); assert.deepEqual(await held(s, m.address), { key: wrong, state: null });
  const p = no(await press(s)); assert.deepEqual([p.status, p.advice.code, p.contractAddress], ['needs-person', 'landed-but-changed', m.address]); assert.equal(sent(io).length, 1);
  const j = await s.join({ ...SPEC, contractAddress: m.address }); assert.ok(!j.ok); assert.equal(j.advice.code, 'landed-but-changed');
  await assert.rejects(s.deployGuard!.resolve(r[0].key, 'store', { id: (await d.deploys.list()).entries[0].id, storedHash: 'x' } as any)); assert.deepEqual((await held(s, m.address)).key, wrong);
  await s.vault.removeSigningKey(m.address as any); assert.deepEqual(rows(await s.recover()), [['stored', 'show', 'deployed', false, m.address, true]]); await kept(s, m); s.stop();
}
{
  const { io, d } = world(true); const s = await d.open(); await press(s); const [m] = d.made; block(io); await s.vault.forContract(m.address).set(PSID, { other: 1 });
  assert.deepEqual(rows(await s.recover()), [['conflict', 'show', 'landed-but-changed', false, m.address, true]]); assert.deepEqual(await held(s, m.address), { key: null, state: { other: 1 } }); s.stop();
  // I244: the person goes on with what is here: a first state where there is none, and the key the contract takes; data that is here stays
  for (const [key, state] of [['x', null], [null, { other: 1 }], ['x', { other: 1 }], ['newer', { other: 1 }]] as const) {
    const w = world(true), other = { tag: 'schnorr', value: '77'.repeat(32) }; let its: any; const nameOf = async (k: any) => String(k?.value); const x = await w.d.open({}, { authority: { now: async () => ({ keys: [key === 'newer' ? other.value : its.value] }), nameOf } as any });
    await press(x); const [m] = w.d.made; its = m.key; block(w.io); if (key) { await x.vault.getSigningKey(m.address as any); await x.vault.setSigningKey(m.address as any, other as any); } if (state) await x.vault.forContract(m.address).set(PSID, state);
    const r = (await x.recover())[0]; assert.equal(r.advice.code, 'landed-but-changed'); const p = no(await press(x)); assert.equal(typeof (p as any).acknowledge, 'function'); await r.acknowledge!(); await new Promise((q) => setTimeout(q, 20));
    assert.deepEqual(await held(x, m.address), { key: key === 'newer' ? other : m.key, state: state ?? m.state }, `${key} ${JSON.stringify(state)}`);
    const j = await x.join({ ...SPEC, contractAddress: m.address }); assert.ok(j.ok, `${key} ${JSON.stringify(state)}: ${(j as any).advice?.text}`); for (const y of await x.recover()) await y.acknowledge?.(); assert.equal(w.d.deploys.m.size, 0); x.stop();
  }
  // another state id's data at the same address is not in the way
  const w = world(true); const x = await w.d.open(); await press(x); await x.vault.forContract(w.d.made[0].address).set('else', { z: 1 }); block(w.io); assert.equal((await x.recover())[0].outcome, 'stored'); await kept(x, w.d.made[0]); assert.deepEqual((await held(x, w.d.made[0].address, 'else')).state, { z: 1 }); x.stop();
  // and one that is stored in the very moment between the look and the write (another tab, another program)
  for (const what of ['state', 'key'] as const) {
    const { io, d } = world(true); const s = await d.open(); await press(s); const [m] = d.made, theirs = { tag: 'schnorr', value: '55'.repeat(32) }, v = Object.getPrototypeOf(s.vault) as any; block(io); let there = false;
    const name = what === 'state' ? 'meta' : 'signingKeyMeta', real = v[name]; v[name] = async (...a: any[]) => { if (!there && a[0] === m.address) { there = true; if (what === 'state') await s.vault.forContract(m.address).set(PSID, { theirs: 1 }); else await s.vault.setSigningKey(m.address as any, theirs as any); } return real(...a); };
    const r = await s.recover(); assert.ok(there, what); assert.notEqual(r[0].outcome, 'stored', what); const h = await held(s, m.address); if (what === 'state') assert.deepEqual(h, { key: null, state: { theirs: 1 } }); else assert.deepEqual(h.key, theirs);
    v[name] = real; assert.deepEqual(rows(await s.recover()).map((x) => x[0]), ['conflict'], what); assert.equal(d.deploys.m.size, 1); s.stop();
  }
  ok('another key or another state stored for the contract meanwhile: neither is replaced, the deployment\'s own are kept, a person is asked; once the wrong key is removed it settles by itself');
}

// ---- 10. what the chain can say besides
for (const [status, first, late] of [['FailEntirely', ['pending', 'auto', 'checking', false, false], ['dropped', 'show', 'did-not-land', true, false]], ['FailFallible', ['undecidable', 'show', 'partly-landed', false, false], ['undecidable', 'show', 'partly-landed', false, false]]] as const) {
  const { io, d } = world(true); const s = await d.open(); await press(s); const [m] = d.made; statuses.set(m.tx, status); block(io); const get = async () => { const [r] = rows(await s.recover()); return [r[0], r[1], r[2], r[3], r[5]]; };
  assert.deepEqual(await get(), first); assert.equal(no(await press(s)).ok, false); assert.equal(sent(io).length, 1); edit(io, (w) => { w.chainTime += 700_000; }); assert.deepEqual(await get(), late); await none(s, m, status); s.stop();
}
ok('failed on chain: FailEntirely is waited out and then gone, FailFallible is a person\'s; nothing is stored, no address is given as a contract');

// ---- 11. deployed, but this page cannot connect
{
  const { io, d } = world(); let down = true; const find = fakeFind(); const s = await d.open({}, { find: async (p: any, o: any) => { if (down) throw new TypeError('Failed to fetch'); return find(p, o); } });
  const r = no(await press(s)), [m] = d.made; assert.deepEqual([r.status, r.advice.code, r.sendAgain, r.contractAddress, r.advice.text], ['already-done', 'deployed', false, m.address, at(SAY.deployNotJoined.en, m.address)]); await kept(s, m); down = false; s.stop();
  const s2 = await (await d.died()).open(); assert.deepEqual(rows(s2.recovered), [['stored', 'show', 'deployed', false, m.address, true]], 'the next page has the address too'); assert.equal(sent(io).length, 1); s2.stop();
  ok('deployed but not connected: says so with the address, and the next start still has it');
}

// ---- 12. onChange: both journals in one list, each outcome once
{
  const wake: (() => void)[] = []; (globalThis as any).addEventListener = (t: string, f: () => void) => { if (t === 'online') wake.push(f); }; // what a browser sends when the network is back
  const { io, d } = world(true); const got: Recovery[][] = []; const s = await d.open({}, { opts: { onChange: (r) => { got.push(r); } }, timing: { waitMs: 20, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 5, refusedSettleMs: 5 } });
  const until = async (f: (l: Recovery[]) => boolean, what: string) => { for (let i = 0; i < 400; i++) { if (got.some(f)) return; if (i % 10 === 0) wake.forEach((w) => w()); await new Promise((r) => setTimeout(r, 5)); } assert.fail(`${what}: ${JSON.stringify(got)}`); };
  edit(io, (w) => { w.landOnSubmit = true; }); const y = yes(await press(s)); assert.deepEqual(got.filter((l) => l.length), [], 'a deployment that is running or done is not in it'); edit(io, (w) => { w.landOnSubmit = false; });
  await y.contract.callTx.vote('yes'); await press(s); const call = (r: Recovery) => r.circuitId === 'vote', dep = (r: Recovery) => !!r.deployment;
  await until((l) => l.some((r) => call(r) && r.advice.code === 'checking') && l.some((r) => dep(r) && r.advice.code === 'checking'), 'both open'); block(io); got.length = 0;
  await until((l) => l.some((r) => dep(r) && r.advice.code === 'deployed'), 'deployed'); await until((l) => l.some((r) => call(r) && r.advice.code === 'saved'), 'saved'); await new Promise((r) => setTimeout(r, 60));
  assert.equal(got.flat().filter((r) => r.advice.code === 'deployed').length, 1); assert.equal(got.flat().filter((r) => r.advice.code === 'saved').length, 1); assert.deepEqual(got.at(-1)!.filter((r) => r.advice.kind === 'auto'), []); everything.push(got); s.stop();
  // the watch looks while deploy() is connecting to the contract that has just landed: deploy() says it, onChange does not
  { const w = world(), find = fakeFind(); let looks = 0; wake.length = 0; got.length = 0;
    const t = await w.d.open({}, { opts: { onChange: (r) => { got.push(r); } }, timing: { waitMs: 200, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 5, refusedSettleMs: 5 }, find: async (p: any, o: any) => { for (; looks < 12; looks++) { wake.forEach((f) => f()); await new Promise((r) => setTimeout(r, 10)); } return find(p, o); } });
    const r = yes(await press(t)); assert.equal(looks, 12); assert.equal(r.contractAddress, w.d.made[0].address); assert.deepEqual(got.flat(), []); t.stop(); }
  delete (globalThis as any).addEventListener;
  ok('onChange: an open call and an open deployment are in one list, and each outcome is given once; nothing of a deployment that deploy() itself is about to return');
}

// ---- 13. nothing to send: mistakes and refusals before the guard
{
  const { io, d } = world(); const s = await d.open();
  for (const bad of [undefined, {}, { ...SPEC, privateStateId: '' }, { ...SPEC, compiledContract: undefined }, { ...SPEC, initialPrivateState: undefined }, { ...SPEC, initialPrivateState: null }, { ...SPEC, privateStateId: undefined }, { ...SPEC, privateStateId: '(no private state) x' }, { ...SPEC, args: 'x' }]) await assert.rejects(s.deploy(bad as any), /call-guard\/start: deploy/);
  assert.deepEqual(said(await press(s, { args: ['throws'] })), ['not-sent', 'show', 'not-sent', true]); assert.deepEqual(said(await press(s, { args: ['no state'] })), ['not-sent', 'show', 'app-config', false]); assert.deepEqual(said(await press(s, { args: ['a function'] })), ['not-sent', 'show', 'app-bug', false]);
  for (const [what, change] of [['no key', (x: any) => { delete x.private.signingKey; }], ['no address', (x: any) => { x.public = {}; }], ['not an address', (x: any) => { x.public.contractAddress = 'my-contract'; }], ['an address in capitals', (x: any) => { x.public.contractAddress = 'AB'.repeat(32); }], ['another era', (x: any) => { x.era = 'v8'; }]] as const) {
    const build = buildDeploy(io, d.made); const t = await d.open({}, { buildDeploy: async (p, o) => { const x = await build(p, o); change(x); return x; } }); assert.deepEqual(said(await press(t)), ['not-sent', 'show', 'app-config', false], what); t.stop();
  }
  const locked = await d.open({}, { coin: (() => { let n = 0; return () => { if (n++) throw Object.assign(new Error('locked'), { type: 'DAppConnectorAPIError', code: 'Disconnected' }); return COIN; }; })() }); assert.deepEqual(said(await press(locked)), ['not-sent', 'show', 'wallet-disconnected', true]); locked.stop();
  assert.deepEqual([sent(io).length, d.deploys.m.size], [0, 0]); const own = { tag: 'schnorr', value: '77'.repeat(32) }; const y = yes(await press(s, { signingKey: own })); assert.deepEqual((await held(s, y.contractAddress)).key, own); s.stop();
  ok('wrong options throw at once; a constructor that throws, no private state, a state the journal cannot hold, a locked wallet: not sent, each with its own advice; a signing key the app gives is the one stored');
}
{ // a record nobody can read: whose it is cannot be told
  const { io, d } = world(true); const s = await d.open(); await press(s); const [k] = [...d.deploys.m.keys()]; d.deploys.m.set(k, '{broken'); const [r] = await s.recover(); assert.deepEqual([r.outcome, r.advice.code, r.deployment], ['unreadable', 'unreadable', undefined]);
  assert.deepEqual(said(await press(s, { privateStateId: 'else' })), ['needs-person', 'show', 'unreadable', false]); assert.equal(sent(io).length, 1); s.stop();
  ok('a record of an earlier deployment that cannot be read: kept, and nothing new is sent');
}

// ---- 14. cut before every single write, hand-over and answer, then opened again; and that second opening cut the same way
{
  const same = async (s: StartSession, d: Device, what: string) => {
    const on = d.made.filter((m) => landed(d.io).includes(m.tx));
    for (const m of d.made) { if (on.includes(m)) await kept(s, m); else await none(s, m, what); }
    return on;
  };
  let cuts = 0, contracts = 0, resent = 0, held1 = 0; const where = new Set<string>();
  for (const when of ['at once', 'later', 'never'] as const) for (let k = 0; ; k++) {
    const { io, d } = world(when !== 'at once'); const s = await d.open(); const from = d.life.steps.length; d.life.at = from + k;
    const r = await s.deploy(SPEC).catch((e) => e); clean(r, d.made); s.stop();
    if (!d.life.dead) { assert.equal(r.ok, when === 'at once'); break; }
    cuts++; const handed = sent(io).length; where.add(d.life.steps.at(-1)!);
    const go = when === 'later' ? block : when === 'never' ? expire : () => {}; go(io);
    // the second opening is cut too, before each of its own writes in turn
    for (let j = 0; ; j++) {
      const copy = { io: memoryWorld(), d: null as unknown as Device }; copy.io.write(structuredClone(io.read())); copy.d = await d.died(); copy.d.io = copy.io; copy.d.life.at = j;
      const again = await copy.d.open().catch(() => null); const died = copy.d.life.dead; if (died) again?.stop(); else copy.d.life.at = Infinity;
      go(copy.io); // (a send again that is on its way)
      if (died) await new Promise((r) => setTimeout(r, 30)); // (waitMs: one that was sent again a moment ago is not sent a third time yet)
      const d2 = died ? await copy.d.died() : copy.d; const s2 = died ? await d2.open() : again!; const what = `${when}, cut before ${k} (${d.life.steps.at(-1)}), opened again and cut before ${died ? j : '–'}`;
      if (when === 'later') block(copy.io); if (when === 'never') expire(copy.io); await s2.recover(); // (I300: the start does not wait for the block of one it sent again)
      const on = await same(s2, d2, what); assert.ok(on.length <= 1, what); if (!handed && on.length) resent++;
      for (const e of (await d2.deploys.list()).entries) assert.ok(e.landed !== undefined && e.nextPrivateState === undefined && e.tx === undefined, `${what}: only a marker may be left`);
      edit(copy.io, (w) => { w.landOnSubmit = true; }); const n = sent(copy.io).length, p = await s2.deploy(SPEC);
      if (on.length) { contracts++; held1++; assert.deepEqual([no(p).status, no(p).contractAddress, sent(copy.io).length], ['already-done', on[0].address, n], what); yes(await s2.deploy(SPEC)); } else yes(p);
      assert.equal(sent(copy.io).length, n + 1, what); s2.stop(); if (!died) break;
    }
  }
  assert.ok(cuts >= 30 && contracts > 50 && resent > 0, JSON.stringify({ cuts, contracts, resent }));
  console.log(`   the last thing done before a cut was one of: ${[...where].join(', ')}`);
  ok(`${cuts} cuts, one before every write, hand-over and answer of a deployment that lands at once, later or never, each opened again with the same done to that opening: what landed has its key and first state (${contracts}), what did not left nothing, the next deploy() was held exactly where one had landed untold (${held1}), and there were never two contracts for one press`);
}

// ---- 15a. I54: the proof or the wallet never answers: said, and the person can stop it; it never goes after that
for (const step of ['prove', 'balance'] as const) {
  const { io, d } = world(), hooks: Hooks = {}; let answer = () => {}; hooks[step] = new Promise<void>((r) => { answer = r; }); const got: Recovery[][] = [];
  const s = await d.open(hooks, { opts: { onChange: (r) => { got.push(r); } }, timing: { waitMs: 200, stallMs: 20, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 } });
  const first = press(s); const cancel = () => got.at(-1)?.find((r) => r.cancel)?.cancel; for (let i = 0; !cancel() && i < 500; i++) await new Promise((r) => setTimeout(r, 5));
  assert.ok(cancel(), step); const row = got.at(-1)![0]; assert.deepEqual([row.advice.code, row.sendAgain, 'circuitId' in row], ['not-sent-yet', false, false]); everything.push(got);
  await cancel()!(); assert.deepEqual(said(await first), ['not-sent', 'show', 'cancelled', true]); assert.deepEqual([d.deploys.m.size, got.at(-1)], [0, []]); await none(s, d.made[0], 'cancelled');
  delete hooks[step]; const y = yes(await press(s)); assert.equal(y.contractAddress, d.made[1].address); // at once, no reload
  answer(); await rest(); assert.deepEqual(sent(io), [d.made[1].tx], 'the late answer sends nothing'); await none(s, d.made[0], 'cancelled'); s.stop();
  ok(`I54 ${step} never answers: told that nothing was sent, cancel() ends it, nothing of it is left or sent when the answer comes after all, and a new deployment goes at once`);
}

// ---- 15b. a contract without private state: its address and signing key are kept all the same
{
  const plain = { kind: 'token', compiledContract: SPEC.compiledContract, privateStateId: undefined, initialPrivateState: undefined };
  const keyOnly = async (s: StartSession, m: Made) => { assert.deepEqual(await s.vault.getSigningKey(m.address as any), m.key); assert.equal((await s.vault.list()).entries.length, 0, 'no private state is stored'); };
  { const { d } = world(); const s = await d.open(); const y = yes(await press(s, plain)); await keyOnly(s, d.made[0]); assert.equal('privateStateId' in y.contract, false); assert.ok((await y.contract.callTx.vote('yes')).ok); await emptied(d); assert.equal(d.deploys.m.size, 0);
    assert.deepEqual(said(await press(s, { ...plain, args: ['a state all the same'] })), ['not-sent', 'show', 'app-config', false]); s.stop(); }
  { const { io, d } = world(true); const s = await d.open(); assert.equal(no(await press(s, plain)).advice.code, 'checking'); const [m] = d.made; assert.equal(await s.vault.getSigningKey(m.address as any), null);
    assert.equal(no(await press(s, plain)).advice.code, 'previous-call-open'); s.stop(); block(io); const s2 = await (await d.died()).open();
    assert.deepEqual(rows(s2.recovered), [['stored', 'show', 'deployed', false, m.address, true]]); assert.equal('privateStateId' in s2.recovered[0].deployment!, false); await keyOnly(s2, m);
    assert.deepEqual([no(await press(s2, plain)).status, sent(io).length], ['already-done', 1]); const j = await s2.join({ compiledContract: SPEC.compiledContract, contractAddress: m.address }); assert.ok(j.ok); assert.deepEqual(j.contract.deployed.deployTxData.private.signingKey, m.key); s2.stop(); }
  { const { io, d } = world(true); const s = await d.open(); await press(s, plain); const [m] = d.made; s.stop(); expire(io); const s2 = await (await d.died()).open(); assert.equal(s2.recovered[0].advice.code, 'did-not-land'); assert.equal(await s2.vault.getSigningKey(m.address as any), null); s2.stop(); }
  { const { io, d } = world(true); const s = await d.open(); await press(s, plain); const [m] = d.made, other = { tag: 'schnorr', value: '55'.repeat(32) }; await s.vault.getSigningKey(m.address as any); await s.vault.setSigningKey(m.address as any, other as any); block(io);
    const [r] = await s.recover(); assert.deepEqual([r.outcome, r.advice.code, r.deployment!.onChain], ['conflict', 'landed-but-changed', true]); assert.deepEqual(await s.vault.getSigningKey(m.address as any), other, 'not replaced'); assert.equal(d.deploys.m.size, 1); everything.push(r); s.stop(); }
  for (const [what, spec] of [['with a private state', {}], ['without one', plain]] as const) { // I317: a later one that came through is the last word, at whatever moment that was found
    const after = async () => { const w = world(true), s = await w.d.open(); await press(s, spec); s.stop(); expire(w.io); const d = await w.d.died(), t = await d.open(); assert.deepEqual(codes(t.recovered), ['did-not-land'], what); return { io: w.io, d, t }; }, codes = (l: Recovery[]) => l.map((r) => r.advice.code), lands = (io: ReturnType<typeof world>['io']) => edit(io, (w) => { w.landOnSubmit = true; });
    { const { io, d, t } = await after(); lands(io); yes(await press(t, spec)); assert.deepEqual(codes(await t.recover()), [], `${what}: pressed again, and it came through`); t.stop(); const u = await (await d.died()).open(); assert.deepEqual(codes(u.recovered), [], what); u.stop(); }
    { const { io, d, t } = await after(); assert.equal(no(await press(t, spec)).advice.code, 'checking'); t.stop(); block(io); const u = await (await d.died()).open(); assert.deepEqual(codes(u.recovered), ['deployed'], `${what}: the page was closed before it came through`); await u.recovered[0].acknowledge!(); assert.deepEqual(codes(await u.recover()), [], what); u.stop(); }
    { const { io, d, t } = await after(); assert.equal(no(await press(t, spec)).advice.code, 'checking'); block(io); assert.equal(no(await press(t, spec)).advice.code, 'deployed'); assert.deepEqual(codes(await t.recover()), [], `${what}: the next press said so`); t.stop(); const u = await (await d.died()).open(); assert.deepEqual(codes(u.recovered), [], what); u.stop(); }
    { const { io, d, t } = await after(); assert.equal(no(await press(t, spec)).advice.code, 'checking'); t.stop(); expire(io); const u = await (await d.died()).open(); assert.deepEqual(codes(u.recovered), ['did-not-land', 'did-not-land'], `${what}: neither came through`); u.stop(); }
  }
  ok('I317: a deployment that did not land is not told any more once a later one is there: at the press, at the next start, at a press that finds it');
  ok('without private state: the key is kept and the contract joined; cut off and landed: told with the address, the key is the contract\'s own, the next press is held once; never landed: no key is left; a constructor that makes a state is not sent');
}

// ---- 15c. FABLE review of f9f3df9
{ // I63: another kind of contract is not held for this one, and never gets its address
  const { io, d } = world(true); const s = await d.open(), of = (kind: string) => ({ kind, privateStateId: undefined, initialPrivateState: undefined }); await press(s, of('token')); s.stop(); block(io); edit(io, (w) => { w.landOnSubmit = true; });
  const s2 = await (await d.died()).open(); assert.deepEqual([s2.recovered[0].deployment!.kind, s2.recovered[0].deployment!.contractAddress], ['token', d.made[0].address]);
  const r = yes(await press(s2, of('registry'))); assert.equal(r.contractAddress, d.made[1].address); const t = no(await press(s2, of('token'))); assert.deepEqual([t.status, t.contractAddress], ['already-done', d.made[0].address]); assert.equal(sent(io).length, 2);
  for (const bad of [of(''), { ...of('x'), kind: undefined }, { kind: 'x' }]) await assert.rejects(s2.deploy({ ...SPEC, ...bad } as any), /needs kind/); s2.stop();
  ok('two kinds of contracts without private state: one that landed unheard holds only its own kind, and its address is given only for that');
}
{ // a request that settled as another one was pressed is not "checking" again when a stall is told
  const { io, d } = world(); const s = await d.open(); const { contractAddress } = yes(await press(s)); const j = await s.join({ ...SPEC, contractAddress }); assert.ok(j.ok); edit(io, (w) => { w.landOnSubmit = false; });
  const x = await j.contract.callTx.vote('yes'); assert.equal(!x.ok && x.advice.code, 'checking'); s.stop(); const got: Recovery[][] = [], codes = () => got.at(-1)?.map((r) => r.advice.code) ?? [];
  const until = async (is: () => boolean, what: string) => { for (let i = 0; i < 500; i++) { if (is()) return; await new Promise((r) => setTimeout(r, 5)); } assert.fail(`${what}: ${JSON.stringify(got.map((l) => l.map((r) => r.advice.code)))}`); };
  const hooks: Hooks = { prove: new Promise(() => {}) }, s2 = await (await d.died()).open(hooks, { opts: { onChange: (r) => { got.push(r); } }, timing: { waitMs: 200, stallMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 } });
  const j2 = await s2.join({ ...SPEC, contractAddress }); assert.ok(j2.ok); await until(() => codes().includes('checking'), 'the first look'); block(io); const n = got.length;
  const y = j2.contract.callTx.vote('no'); await until(() => !!got.at(-1)?.some((r) => r.cancel), 'stalled'); assert.deepEqual(codes(), ['not-sent-yet']); await got.at(-1)!.find((r) => r.cancel)!.cancel!();
  const r = await y; assert.ok(!r.ok); assert.deepEqual([r.advice.code, r.earlier?.advice.code], ['cancelled', 'saved']); assert.deepEqual(codes(), []); assert.ok(!got.slice(n).flat().some((v) => v.advice.kind === 'auto')); s2.stop();
  ok('a settled request does not come back as "checking" in onChange when another one stalls or is cancelled');
}
{ // cancelled while it waits to go past a refused one: nothing went past it
  const { io, d } = world(true), hooks: Hooks = { refuse: 'before' }, got: Recovery[][] = []; const s = await d.open(hooks, { opts: { onChange: (r) => { got.push(r); } }, timing: { waitMs: 200, stallMs: 20, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 400 } });
  assert.equal(no(await press(s)).status, 'refused'); const [m] = d.made; hooks.refuse = undefined; const y = press(s); for (let i = 0; !got.at(-1)?.some((r) => r.cancel) && i < 60; i++) await new Promise((r) => setTimeout(r, 5));
  await got.at(-1)!.find((r) => r.cancel)!.cancel!(); assert.equal(no(await y).advice.code, 'cancelled'); await new Promise((r) => setTimeout(r, 450)); assert.equal(sent(io).length, 0);
  assert.deepEqual(rows((await s.recover()).filter((r) => r.deployment?.contractAddress === m.address)), [['pending', 'show', 'wallet-refused', true, m.address, false]]); s.stop();
  ok('a deployment cancelled before it went past a refused one leaves that one as it was: refused, and it can be done again');
}

// ---- 15. secrets
{
  assert.ok(made.length > 40 && everything.length > 60); clean(everything, made);
  assert.throws(() => clean({ a: { b: new Error(`x ${made[0].key.value}`) } }, made), /got out/);
  ok(`no signing key and no private state in ${everything.length} results, rows and errors of ${made.length} deployments`);
}
void ([keyOf, memoryLocks, isolatedLocks, pageLiveness] as unknown); void (0 as unknown as JournalEntry | More);
console.log(`${passed} passed`);
