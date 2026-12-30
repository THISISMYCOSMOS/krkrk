// @proof-kit/call-guard/start (start/index.ts): the default path, in one process, through the fake world of
// start.fixture.ts. Every result a person may see carries exactly one Advice; sendAgain is true only when nothing was
// sent or the chain proved the call can no longer land; join never makes a fresh state (N1).
//   node test/start.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MemoryLevel } from 'memory-level';
import { startCallGuard, StartError, NotSentError as StartNotSent, OldStoreError, type StartEnvironment, type CallOutcome, type JoinResult } from '../start/index.ts';
import { answered } from '../start/soon.ts';
import { adviceForOutcome, adviceForError, codeOfCause, textOf, ADVICE_CODES, SAY, NOTE, type Advice, type AdviceCode } from '../start/advice.ts';
import { MemoryJournalStore, CallNotStoredError, PendingCallError, InvariantError, JournalValueError, NotSentError, WalletRefusedError, RefusedCallLandedError, type Outcome } from '../src/browser.ts';
import { nodeLiveness } from '../src/index.ts';
import * as V from '../vault/index.ts';
import { memoryLocks } from '../vault/index.ts';
import { bare, ADDR, PSID, COIN, PW, memoryWorld, edit, fakeChain, fakeProviders, fakeSdk, fakeFind, type Hooks, type WorldIo, rawVault } from './start.fixture.ts';

let passed = 0;
const ok = (msg: string) => { passed++; console.log(`ok ${msg}`); };
const SPEC = { contractAddress: ADDR, privateStateId: PSID, compiledContract: { name: 'Voting' } };

/** One device: storage that survives a reload (Level backend, journal, locks), and a session over it. */
function device(io: WorldIo) {
  const db = new MemoryLevel<string, string>(); const journal = new MemoryJournalStore(); const locks = memoryLocks();
  const finds = { n: 0 };
  const start = async (hooks: Hooks = {}, config?: Record<string, unknown>, extra: Partial<StartEnvironment> = {}) => {
    const chain = fakeChain(io);
    const env: StartEnvironment = { journal, liveness: nodeLiveness(), locks, levelFactory: () => db, password: () => PW, chain, sdk: fakeSdk(io, hooks), find: fakeFind(finds), timing: { waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 }, ...extra };
    return startCallGuard({ backup: 'remind', providers: fakeProviders(io, hooks, config), name: 'unit-dapp', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'en' }, env);
  };
  return { db, journal, locks, finds, start };
}
const oneSentence = (a: Advice) => {
  assert.ok(a.kind === 'auto' || a.kind === 'show', 'advice kind');
  assert.ok(typeof a.text === 'string' && a.text.length > 10 && !a.text.includes('\n'), `advice text: ${a.text}`);
  if (a.kind === 'auto') assert.equal(typeof a.run, 'function'); else assert.ok(!('run' in a));
};
const notOk = (r: CallOutcome) => { assert.equal(r.ok, false); return r as Extract<CallOutcome, { ok: false }>; };

// ---- 1. options are checked before anything is opened
{
  const io = memoryWorld(); const d = device(io);
  await assert.rejects(startCallGuard({ backup: 'remind', providers: fakeProviders(io), name: '', indexerUri: 'http://x' } as any, {}), /name/);
  await assert.rejects(startCallGuard({ backup: 'remind', providers: fakeProviders(io), name: 'a b', indexerUri: 'http://x' } as any, {}), /name/);
  await assert.rejects(startCallGuard({ backup: 'remind', providers: fakeProviders(io), name: 'ok', indexerUri: 'ws://x' } as any, {}), /indexerUri/);
  await assert.rejects(startCallGuard({ backup: 'remind', providers: { config: { networkId: 'undeployed' } }, name: 'ok', indexerUri: 'http://x' } as any, {}), /getCoinPublicKey/);
  await assert.rejects(startCallGuard({ backup: 'remind', providers: { walletProvider: { getCoinPublicKey: () => COIN } }, name: 'ok', indexerUri: 'http://x' } as any, {}), /networkId/);
  assert.equal(d.finds.n, 0);
  ok('options checked first: name, indexerUri, providers.walletProvider.getCoinPublicKey, providers.config.networkId');
}

// ---- 2. the wiring: vault in place, ttlSeconds, scope = coin public key, empty recovery
{
  const io = memoryWorld(); const d = device(io);
  const s = await d.start();
  assert.deepEqual(s.recovered, []);
  assert.equal(s.providers.privateStateProvider, s.vault);
  assert.equal(s.providers.config.ttlSeconds, 600);
  assert.equal(s.providers.config.networkId, 'undeployed');
  assert.equal(s.vault.scope, COIN);
  assert.equal((await s.vault.environment()).signingKeys, 'include');
  s.stop();
  const s2 = await d.start({}, { networkId: 'undeployed', ttlSeconds: 3600 });
  assert.equal(s2.providers.config.ttlSeconds, 3600, "the app's own ttlSeconds is kept");
  s2.stop();
  ok('wiring: privateStateProvider = vault, signingKeys include, scope = coin public key, ttlSeconds 600 when absent (3600 kept), recovered [] on an empty device');
}

// ---- 2b. callTxWith: the recipient's encryption key reaches midnight-js; it is no part of "the same request"
{
  const io = memoryWorld(), d = device(io), seen: unknown[] = [], hooks: Hooks = {};
  const real = fakeSdk(io, hooks), sdk = { ...real, createUnprovenCallTx: async (p: any, o: any) => {
    seen.push(o.additionalCoinEncPublicKeyMappings);
    if (!o.additionalCoinEncPublicKeyMappings?.has('bob')) throw Object.assign(new Error('Unable to resolve encryption public key for recipient bob. Provide a mapping via the encryptionPublicKeyResolver.'), { name: 'ZswapOutputResolutionError' }); // as midnight-js 6.0.0
    return real.createUnprovenCallTx(p, o);
  } };
  const s = await d.start(hooks, undefined, { sdk }); const j = await s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(j.ok);
  const none = notOk(await j.contract.callTx.vote('bob', 5n)); assert.deepEqual([none.status, none.advice.code, none.sendAgain, (await s.guard.pending()).entries.length], ['not-sent', 'recipient-key-missing', false, 0]);
  const keys = new Map([['bob', 'key']]), withKey = j.contract.callTxWith({ additionalCoinEncPublicKeyMappings: keys }); keys.clear(); // what was given counts, not what the app does with its Map later
  assert.ok((await withKey.vote('bob', 5n)).ok); assert.deepEqual(seen, [undefined, new Map([['bob', 'key']])]);
  assert.throws(() => j.contract.callTxWith({ additionalCoinEncPublicKeyMappings: { bob: 'key' } as any }), /must be a Map/);
  assert.equal(codeOfCause(Object.assign(new Error('Ambiguous transient: 2 outputs'), { name: 'ZswapOutputResolutionError' })), 'app-bug'); // (I240)
  s.stop();
  ok('callTxWith: the recipient key is passed on, guarded as callTx; without it recipient-key-missing, nothing kept');
}

// ---- 2c. batch: several calls as one request; a batch that is wrong throws before anything runs
{
  const io = memoryWorld(), d = device(io), hooks: Hooks = {}, made: any[] = [], real = fakeSdk(io, hooks);
  const s = await d.start(hooks, undefined, { sdk: { ...real, createUnprovenCallTx: async (p: any, o: any) => { made.push(o); return real.createUnprovenCallTx(p, o); } } });
  const once = { ledger: () => ({ onceUsed: { member: () => false } }), circuits: { reveal: () => ({ secret: new Uint8Array(32), name: 'x' }) } };
  const j = await s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(j.ok); const keys = new Map([['bob', 'key']]);
  const r = await j.contract.batch([{ circuit: 'vote', args: ['yes'] }, { circuit: 'reveal' }], { additionalCoinEncPublicKeyMappings: keys }); assert.ok(r.ok);
  assert.deepEqual([made[0].circuitId, made[0].calls, made[0].additionalCoinEncPublicKeyMappings, made.length], ['vote+reveal', [{ circuitId: 'vote', args: ['yes'] }, { circuitId: 'reveal', args: [] }], keys, 1]);
  const bad = (c: any, why: RegExp, o?: any) => assert.throws(() => { void j.contract.batch(c, o); }, why);
  bad([{ circuit: 'vote' }], /at least two/); bad(undefined, /at least two/); bad([{ circuit: 'vote' }, { circuit: 'no' }], /no circuit "no"/); bad([{ circuit: 'vote' }, { circuit: 'reveal' }], /must be a Map/, { additionalCoinEncPublicKeyMappings: {} });
  const o = await s.join({ ...SPEC, once }); assert.ok(o.ok); assert.throws(() => { void o.contract.batch([{ circuit: 'vote' }, { circuit: 'reveal' }]); }, /uses once\(\)/); assert.equal(made.length, 1);
  // I313: from the press on, also while this file waits before the guard has them
  const row = [1n], bytes = new Uint8Array([1]), one = j.contract.callTx.vote(row, bytes), wait = [new Promise((r) => void one.then(r))]; row[0] = 2n; bytes[0] = 9; await Promise.all(wait); const calls = [{ circuit: 'vote', args: [row] }, { circuit: 'reveal' }], two = j.contract.batch(calls); row[0] = 3n; calls[0].args![0] = [4n]; assert.ok((await one).ok); assert.ok((await two).ok);
  assert.deepEqual([made[1].args, made[2].calls[0].args], [[[1n], new Uint8Array([1])], [[2n]]]);
  { const mine: any = { ...SPEC }, x = await s.join(mine); assert.ok(x.ok); mine.contractAddress = 'ff'.repeat(32); mine.privateStateId = 'other'; made.length = 0; assert.ok((await x.contract.batch([{ circuit: 'vote', args: ['yes'] }, { circuit: 'reveal' }])).ok); assert.ok((await x.contract.callTxWith({}).vote('yes')).ok);
    assert.deepEqual(made.map((m) => [m.contractAddress, m.privateStateId]), [[SPEC.contractAddress, SPEC.privateStateId], [SPEC.contractAddress, SPEC.privateStateId]], 'one object used for two joins: each contract is the one it was joined as'); }
  { const first = { votes: 0, secret: 's' }, d2 = device(memoryWorld()), s2 = await d2.start(), going = s2.joinAsNew(SPEC, first); first.votes = 7; first.secret = 'changed'; assert.ok((await going).ok); assert.deepEqual(await s2.vault.open(SPEC.contractAddress, SPEC.privateStateId), { votes: 0, secret: 's' }); s2.stop(); }
  s.stop();
  ok('batch: one request with every circuit and its arguments; fewer than two calls, an unknown circuit or once(): thrown at once');
}

// ---- 3. N1: join on a device that holds nothing -> refused, nothing written; joinAsNew creates; joinAsNew never overwrites
{
  const io = memoryWorld(); const d = device(io);
  const s = await d.start();
  const j = await s.join(SPEC);
  assert.equal(j.ok, false);
  if (j.ok) throw new Error('unreachable');
  assert.equal(j.advice.kind, 'show'); assert.equal(j.advice.code, 'state-missing'); oneSentence(j.advice);
  assert.equal((j.error as any).code, 'CALL_GUARD_VAULT_STATE_MISSING');
  assert.equal(d.finds.n, 0, 'find is not called (it would write a fresh signing key)');
  assert.equal(await s.vault.forContract(ADDR).get(PSID), null);
  assert.equal(await s.vault.getSigningKey(ADDR), null);
  const n = await s.joinAsNew(SPEC, { votes: 0, secret: 'mine' });
  assert.equal(n.ok, true);
  assert.deepEqual(await s.vault.forContract(ADDR).get(PSID), { votes: 0, secret: 'mine' });
  assert.ok(JSON.stringify(await s.vault.getSigningKey(ADDR)).includes('fe'.repeat(32)), "find's signing key is kept by the vault");
  const again = await s.joinAsNew(SPEC, { votes: 0, secret: 'other' });
  assert.equal(again.ok, true);
  assert.deepEqual(await s.vault.forContract(ADDR).get(PSID), { votes: 0, secret: 'mine' }, 'joinAsNew over a stored state keeps it');
  const j2 = await s.join(SPEC); assert.equal(j2.ok, true);
  if (j2.ok) assert.deepEqual(Object.keys(j2.contract.callTx).sort(), ['reveal', 'vote']);
  s.stop();
  ok('N1: join on an empty device -> state-missing (show), find not called, nothing written; joinAsNew stores the first state once and never overwrites; join then attaches');
}

// ---- 4. results of callTx: landed, not sent, offline -> reload -> saved, pending, PendingCallError, value error
{
  const io = memoryWorld(); const d = device(io);
  const hooks: Hooks = {};
  let s = await d.start(hooks);
  await s.joinAsNew(SPEC, { votes: 0, secret: 'mine' });
  let j = await s.join(SPEC); if (!j.ok) throw new Error('join');
  const r1 = await j.contract.callTx.vote('yes');
  assert.equal(r1.ok, true);
  if (r1.ok) assert.equal(r1.result.status, 'SucceedEntirely');
  assert.deepEqual(await s.vault.forContract(ADDR).get(PSID), { votes: 1, secret: 'mine' });
  assert.equal((await s.guard.pending()).entries.length, 0);
  ok('landed: ok true, state saved through the vault, journal empty');

  hooks.buildThrows = new Error('witness threw');
  const r2 = notOk(await j.contract.callTx.vote('yes'));
  assert.equal(r2.status, 'not-sent'); assert.equal(r2.sendAgain, true); assert.equal(r2.advice.code, 'not-sent'); assert.equal(r2.advice.kind, 'show'); oneSentence(r2.advice);
  delete hooks.buildThrows;
  ok('not sent (proving failed): status not-sent, sendAgain true, one sentence');

  // submit lands, then the chain cannot be asked: offline, kept; the tab reloads; the chain is back: saved
  hooks.afterSubmit = () => edit(io, (w) => { w.offline = true; });
  const r3 = notOk(await j.contract.callTx.vote('yes'));
  assert.ok(r3.error instanceof CallNotStoredError);
  assert.equal(r3.status, 'waiting'); assert.equal(r3.sendAgain, false); assert.equal(r3.advice.kind, 'auto'); assert.equal(r3.advice.code, 'offline'); oneSentence(r3.advice);
  delete hooks.afterSubmit;
  s.stop();
  edit(io, (w) => { w.offline = false; });
  s = await d.start(hooks); // reload: same storage, new objects
  assert.deepEqual(s.recovered.map((r) => [r.outcome, r.advice.code, r.sendAgain]), [['stored', 'saved', false]]);
  assert.deepEqual(await s.vault.forContract(ADDR).get(PSID), { votes: 2, secret: 'mine' });
  // I50: `recovered` says so, but nobody is known to have read it: the same press again is held, once (4e)
  j = await s.join(SPEC); if (!j.ok) throw new Error('join');
  const h3 = notOk(await j.contract.callTx.vote('yes')); assert.deepEqual([h3.status, h3.sendAgain, bare(h3.advice.text)], ['already-done', false, SAY.earlierLandedHeld.en]);
  assert.deepEqual(await s.vault.forContract(ADDR).get(PSID), { votes: 2, secret: 'mine' }); assert.equal((await s.guard.pending()).entries.length, 0, 'told: nothing left');
  ok('offline after submit: waiting (auto offline, sendAgain false); after a reload with the chain back: recovered stored / saved, votes 2; the same press again: held once');

  // not in a block yet: pending; advice.run() looks again; a second call meanwhile is refused (previous-call-open)
  edit(io, (w) => { w.landOnSubmit = false; });
  const r4 = notOk(await j.contract.callTx.vote('yes'));
  assert.equal(r4.status, 'waiting'); assert.equal(r4.advice.code, 'checking'); assert.equal(r4.advice.kind, 'auto'); assert.equal(r4.sendAgain, false);
  const r5 = notOk(await j.contract.callTx.vote('no'));
  assert.ok(r5.error instanceof PendingCallError);
  assert.equal(r5.status, 'waiting'); assert.equal(r5.advice.code, 'previous-call-open'); assert.equal(r5.sendAgain, false);
  edit(io, (w) => { for (const id of Object.keys(w.mempool)) { w.landed[id] = 99; } w.mempool = {}; w.landOnSubmit = true; });
  if (r4.advice.kind !== 'auto') throw new Error('auto');
  const after = await r4.advice.run() as any[]; await after[0].acknowledge(); // the person was told
  assert.deepEqual(after.map((r) => r.outcome), ['stored']);
  assert.deepEqual(await s.vault.forContract(ADDR).get(PSID), { votes: 3, secret: 'mine' });
  ok('pending: waiting (auto checking); a second call meanwhile: previous-call-open, sendAgain false; advice.run() after the block -> stored, votes 3');

  // the chain never shows it and chain time passes TTL + margin: dropped, sendAgain true
  edit(io, (w) => { w.landOnSubmit = false; });
  const r6 = notOk(await j.contract.callTx.vote('yes'));
  assert.equal(r6.advice.code, 'checking');
  edit(io, (w) => { w.mempool = {}; w.chainTime += 3_600_000; w.landOnSubmit = true; });
  const dr = await s.recover();
  assert.deepEqual(dr.map((r) => [r.outcome, r.advice.code, r.sendAgain]), [['dropped', 'did-not-land', true]]);
  assert.deepEqual(await s.vault.forContract(ADDR).get(PSID), { votes: 3, secret: 'mine' });
  ok('expired unseen: recover -> dropped / did-not-land, sendAgain true, state unchanged');

  // a value the journal cannot keep: nothing sent, app-bug, sendAgain false
  hooks.nextState = (cur) => ({ ...cur, when: undefined });
  const r7 = notOk(await j.contract.callTx.vote('yes'));
  assert.ok(r7.error instanceof JournalValueError);
  assert.equal(r7.status, 'not-sent'); assert.equal(r7.advice.code, 'app-bug'); assert.equal(r7.sendAgain, false);
  delete hooks.nextState;
  ok('JournalValueError: not sent, app-bug, sendAgain false');

  // conflict: the call lands, but the stored state changes before it is settled (another program wrote it)
  hooks.afterSubmit = () => edit(io, (w) => { w.offline = true; });
  notOk(await j.contract.callTx.vote('yes'));
  delete hooks.afterSubmit;
  await s.vault.forContract(ADDR).set(PSID, { votes: 40, secret: 'mine' });
  edit(io, (w) => { w.offline = false; });
  const cr = (await s.recover()).filter((r) => r.outcome !== 'dropped'); // (I145: one of before that did not land is told until acknowledged)
  assert.deepEqual(cr.map((r) => [r.outcome, r.advice.kind, r.advice.code, r.sendAgain]), [['conflict', 'show', 'landed-but-changed', false]]);
  assert.deepEqual(await s.vault.forContract(ADDR).get(PSID), { votes: 40, secret: 'mine' }, 'nothing overwritten');
  const blocked = notOk(await j.contract.callTx.vote('yes'));
  assert.equal(blocked.advice.code, 'landed-but-changed', 'the next call shows the earlier call\'s advice');
  assert.equal(blocked.sendAgain, false);
  s.stop();
  ok('conflict: recover -> show landed-but-changed, nothing overwritten; the next call is refused with the same advice');
}

// ---- 4c. S8 (I35 S8, I47): the wallet refuses. Not "nothing changed": the entry is kept; the next call through this
// start path checks it first; a refused call that landed is done (not sent twice); both landing goes to a person
{
  const io = memoryWorld(); const d = device(io);
  const hooks: Hooks = {};
  const s = await d.start(hooks);
  await s.joinAsNew(SPEC, { votes: 0, secret: 'mine' });
  const j = await s.join(SPEC); if (!j.ok) throw new Error('join');
  const votes = async () => ((await s.vault.forContract(ADDR).get(PSID)) as any).votes;

  // a) refused before relaying: refused / wallet-refused, sendAgain true (this path checks first), not "nothing changed"
  hooks.refuse = 'before';
  const a1 = notOk(await j.contract.callTx.vote('yes'));
  delete hooks.refuse;
  assert.ok(a1.error instanceof WalletRefusedError);
  assert.deepEqual([a1.status, a1.advice.kind, a1.advice.code, a1.sendAgain], ['refused', 'show', 'wallet-refused', true]); oneSentence(a1.advice);
  assert.doesNotMatch(a1.advice.text, /Nothing changed/);
  assert.doesNotMatch(textOf('wallet-refused', 'ko'), /아무것도 바뀌지 않았/);
  assert.equal((await s.guard.pending()).entries.length, 1, 'the refused entry is kept');
  const rec = await s.recover();
  assert.deepEqual(rec.map((r) => [r.outcome, r.advice.code, r.sendAgain]), [['pending', 'wallet-refused', true]], 'recovery of a refused entry in its slot: wallet-refused, not "checking, do not send"');
  const a2 = await j.contract.callTx.vote('yes');
  assert.equal(a2.ok, true, 'the next call is not blocked by the refused entry');
  assert.equal(await votes(), 1);
  edit(io, (w) => { w.chainTime += 3_600_000; });
  const gone = await s.recover();
  assert.deepEqual(gone.map((r) => [r.outcome, r.advice.code, r.sendAgain]), [['dropped', 'refused-gone', false]], 'the aside refused entry expires: refused-gone, the later call stands');
  assert.equal((await s.guard.pending()).entries.length, 0);
  ok('S8 a: wallet refuses -> refused / wallet-refused (show, sendAgain true, not "nothing changed"), entry kept; recovery says wallet-refused; next call sent and saved; after TTL the aside entry -> refused-gone, sendAgain false');

  // b) refused after relaying and it lands: recovery -> refused-landed (saved, do not send again)
  hooks.refuse = 'after-relay';
  const b1 = notOk(await j.contract.callTx.vote('yes'));
  delete hooks.refuse;
  assert.equal(b1.advice.code, 'wallet-refused');
  const brec = await s.recover();
  assert.deepEqual(brec.map((r) => [r.outcome, r.advice.code, r.sendAgain]), [['stored', 'refused-landed', false]]);
  assert.equal(await votes(), 2, 'the refused call that landed is saved once');
  // ACCEPTANCE-RC3 #1 (unit 20/20, devnet 3/3: chain 2, device 2 after one refusal and one press): the recovery had
  // settled it and nothing was left. Now the app that only shows r.advice (the START.md example, no onChange) is safe:
  // shown at every start until known, and the next press is not sent, once.
  const landedNow = () => Object.keys(io.read().landed).length; const n0 = landedNow();
  const s1 = await d.start(hooks); assert.deepEqual(s1.recovered.map((r) => [r.outcome, r.advice.code, r.sendAgain, typeof r.acknowledge]), [['stored', 'refused-landed', false, 'function']], 'after a restart it is shown again');
  const j1 = await s1.join(SPEC); if (!j1.ok) throw new Error('join');
  const p1 = notOk(await j1.contract.callTx.vote('yes'));
  assert.deepEqual([p1.status, p1.advice.code, p1.sendAgain, landedNow(), await votes()], ['already-done', 'refused-landed', false, n0, 2], 'the press after a settled refusal is not sent');
  assert.deepEqual(await s1.recover(), [], 'told: nothing left'); s1.stop();
  ok('S8 b / ACCEPTANCE-RC3 #1: refused after relaying, landed -> recovery stored / refused-landed (show, sendAgain false), again after a restart; the press after it -> already-done, not sent, votes 2');
  // ... settled by the watch while the page is open and the app has no onChange; 20 times
  for (let i = 0; i < 20; i++) {
    const w = memoryWorld(); const dv = device(w); const h: Hooks = {}; const sw = await dv.start(h, undefined, { timing: { waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 5, refusedSettleMs: 5 } });
    await sw.joinAsNew(SPEC, { votes: 0, secret: 'mine' }); const jw = await sw.join(SPEC); if (!jw.ok) throw new Error('join');
    h.refuse = 'after-relay'; assert.equal(notOk(await jw.contract.callTx.vote('yes')).advice.code, 'wallet-refused'); delete h.refuse;
    for (let k = 0; k < 400 && !(await sw.guard.pending()).entries.some((e) => e.landed); k++) await new Promise((r) => setTimeout(r, 5));
    assert.ok((await sw.guard.pending()).entries.some((e) => e.landed), 'the watch settled it');
    const again = notOk(await jw.contract.callTx.vote('yes')); const st: any = await sw.vault.forContract(SPEC.contractAddress).get(PSID);
    assert.deepEqual([again.status, Object.keys(w.read().landed).length, st.votes], ['already-done', 1, 1]);
    if (i === 0) { // told by the app itself: acknowledge() of the recovery, then the next press is a new action
      h.refuse = 'after-relay'; notOk(await jw.contract.callTx.vote('yes')); delete h.refuse;
      const [rec] = await sw.recover(); await rec.acknowledge!(); await rec.acknowledge!(); assert.deepEqual(await sw.recover(), []);
      assert.equal((await jw.contract.callTx.vote('yes')).ok, true); assert.equal(Object.keys(w.read().landed).length, 3);
    }
    sw.stop();
  }
  ok('ACCEPTANCE-RC3 #1: settled by the built-in watch, no onChange, then pressed again, 20 times: already-done, chain 1 = device 1 every time; recovery.acknowledge() lets the next press through');

  // c) refused after relaying, landed, the person presses again: RefusedCallLandedError -> already-done, sent once
  hooks.refuse = 'after-relay';
  notOk(await j.contract.callTx.vote('yes'));
  delete hooks.refuse;
  const sent = Object.keys(io.read().landed).length;
  const c1 = notOk(await j.contract.callTx.vote('yes'));
  assert.ok(c1.error instanceof RefusedCallLandedError);
  assert.deepEqual([c1.status, c1.advice.kind, c1.advice.code, c1.sendAgain], ['already-done', 'show', 'refused-landed', false]); oneSentence(c1.advice);
  assert.equal(Object.keys(io.read().landed).length, sent, 'the new call was not sent');
  assert.equal(await votes(), 3, 'done once, not twice');
  ok('S8 c: refused after relaying, landed, pressed again -> RefusedCallLandedError: already-done / refused-landed (show, sendAgain false), not sent, votes 3');

  // d) refused after relaying, still in the mempool; the next call goes and lands; then the refused one lands too
  edit(io, (w) => { w.landOnSubmit = false; });
  hooks.refuse = 'after-relay';
  notOk(await j.contract.callTx.vote('yes'));
  delete hooks.refuse;
  const held = Object.keys(io.read().mempool);
  edit(io, (w) => { w.landOnSubmit = true; });
  const d2 = await j.contract.callTx.vote('yes');
  assert.equal(d2.ok, true, 'the refused entry is not on the chain: the next call goes');
  edit(io, (w) => { for (const id of held) w.landed[id] = 500; w.mempool = {}; });
  const drec = await s.recover();
  assert.deepEqual(drec.map((r) => [r.outcome, r.reason, r.advice.kind, r.advice.code, r.sendAgain]), [['conflict', 'double-landing', 'show', 'double-landing', false]]);
  oneSentence(drec[0].advice);
  const d3 = notOk(await j.contract.callTx.vote('yes'));
  assert.equal(d3.advice.code, 'double-landing', 'the next call shows the person the double landing');
  assert.equal(d3.sendAgain, false);
  s.stop();
  // e) a { code: 'Rejected' } without type is not a DApp connector refusal (S8 narrowed it): ambiguous, wait
  const io2 = memoryWorld(); const d2v = device(io2); const h2: Hooks = {};
  const s2 = await d2v.start(h2);
  await s2.joinAsNew(SPEC, { votes: 0, secret: 'mine' });
  const j2 = await s2.join(SPEC); if (!j2.ok) throw new Error('join');
  h2.refuse = 'untyped';
  const e1 = notOk(await j2.contract.callTx.vote('yes'));
  assert.ok(e1.error instanceof CallNotStoredError);
  assert.deepEqual([e1.status, e1.advice.kind, e1.advice.code, e1.sendAgain], ['waiting', 'auto', 'checking', false]);
  s2.stop();
  ok('S8 d: refused call and the later call both land -> recovery conflict / double-landing (show, sendAgain false); the next call is refused with the same advice; a { code: Rejected } without type -> waiting / checking (auto, sendAgain false)');
}

// ---- 4d. I49 (ACCEPTANCE-RC3-R2 N1): the wallet never answers submitTx (Lace after its node connection broke; start path 5/5
// hung for good, the request on chain)
const te = new TextEncoder(), td = new TextDecoder();
const setup = async (extra: { onChange?: (rs: any[]) => void; watchMinMs?: number; resend?: boolean; waitMs?: number; stallMs?: number } = {}) => {
  const io = memoryWorld(); const d = device(io); const hooks: Hooks = {}; let handed = 0; hooks.beforeSubmit = () => { handed++; };
  const sdk = { ...fakeSdk(io, hooks), ...(extra.resend ? { txBytes: (tx: any) => te.encode(JSON.stringify(tx)), fromBytes: (b: Uint8Array) => JSON.parse(td.decode(b)) } : {}) };
  const start = () => startCallGuard({ backup: 'remind', providers: fakeProviders(io, hooks), name: 'unit-dapp', indexerUri: 'http://x', lang: 'ko', ...(extra.onChange ? { onChange: extra.onChange } : {}) },
    { journal: d.journal, liveness: nodeLiveness(), locks: d.locks, levelFactory: () => d.db, password: () => PW, chain: fakeChain(io), sdk, find: fakeFind(), timing: { waitMs: extra.waitMs ?? 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: extra.watchMinMs ?? 60_000, refusedSettleMs: 5, ...(extra.stallMs !== undefined ? { stallMs: extra.stallMs } : {}) } });
  /** The page (again): a session of its own over the same storage. */
  const open = async () => { const s = await start(); const j = await s.join(SPEC); if (!j.ok) throw new Error('join'); return { s, c: j.contract.callTx }; };
  const s0 = await start(); await s0.joinAsNew(SPEC, { votes: 0, secret: 'mine' }); s0.stop(); const { s, c } = await open();
  const books = async () => [Object.keys(io.read().landed).length, ((await s.vault.forContract(ADDR).get(PSID)) as any).votes];
  const block = () => edit(io, (w) => { for (const id of Object.keys(w.mempool)) w.landed[id] = 99; w.mempool = {}; w.landOnSubmit = true; });
  /** The request is handed over, and the page goes before anything is on chain. */
  const cut = async (...args: unknown[]) => { edit(io, (w) => { w.landOnSubmit = false; }); notOk(await c.vote(...args)); s.stop(); };
  return { io, d, hooks, open, s, c, books, block, cut, handed: () => handed };
};
/** Held: not sent, said in one sentence, and not "send again". */
const held = (r: CallOutcome) => { const h = notOk(r); assert.deepEqual([h.status, h.advice.kind, h.advice.code, bare(h.advice.text), h.sendAgain, h.earlier?.outcome], ['already-done', 'show', 'saved', SAY.earlierLandedHeld.ko, false, 'stored'], JSON.stringify(h)); oneSentence(h.advice); assert.doesNotMatch(h.earlier!.advice.text, /이번 요청과 따로|요청도/, 'this one was not sent (I328)'); assert.ok(h.error instanceof PendingCallError); return h; };
{
  // a) it landed: ok, saved, although the wallet never answers; nothing left open
  { const x = await setup(); x.hooks.answer = new Promise(() => {}); const r = await x.c.vote('yes'); assert.equal(r.ok, true, JSON.stringify(r)); assert.deepEqual(await x.books(), [1, 1]); assert.equal((await x.s.guard.pending()).entries.length, 0); x.s.stop(); }
  // b) not in a block within the wait: one sentence that says the wallet is silent; then saved from the chain
  { const x = await setup(); x.hooks.answer = new Promise(() => {}); edit(x.io, (w) => { w.landOnSubmit = false; });
    const t = performance.now(); const r = notOk(await x.c.vote('yes')); assert.ok(performance.now() - t < 1_000, 'bounded');
    assert.deepEqual([r.status, r.advice.kind, r.advice.code, r.sendAgain, (r.error as any).reason, bare(r.advice.text)], ['waiting', 'auto', 'checking', false, 'no-wallet-answer', SAY.walletSilent.ko]); oneSentence(r.advice);
    x.block(); assert.deepEqual((await x.s.recover()).map((y) => y.advice.code), ['saved']); assert.deepEqual(await x.books(), [1, 1]); x.s.stop(); }
  ok('I49 the wallet never answers: landed -> ok and saved; not in a block within the wait -> waiting / checking (sendAgain false) with its own sentence, then saved from the chain');
}

// ---- 4e. I50: one wish is not done twice because nobody heard that it was done
{
  // a) in one page: told "do not send it again", it lands, the same button again: held, once; then it goes
  { const x = await setup(); edit(x.io, (w) => { w.landOnSubmit = false; }); assert.equal(notOk(await x.c.vote('yes')).sendAgain, false);
    const again = notOk(await x.c.vote('yes')); assert.deepEqual([again.status, again.advice.code, again.earlier?.advice.code], ['waiting', 'previous-call-open', 'checking']); // still open: names it
    x.block(); held(await x.c.vote('yes')); assert.deepEqual(await x.books(), [1, 1]);
    const next = await x.c.vote('yes'); assert.equal(next.ok, true); assert.equal(next.earlier, undefined); assert.deepEqual(await x.books(), [2, 2]); x.s.stop(); }
  // b) after a reload, whoever settled it (the press itself, the start's own recover(), an earlier session): held once, then it goes
  for (const when of ['at the press', 'at the start', 'two starts ago'] as const) {
    const x = await setup(); await x.cut('yes'); if (when !== 'at the press') x.block();
    if (when === 'two starts ago') (await x.open()).s.stop();
    const p = await x.open(); assert.deepEqual(p.s.recovered.map((y) => [y.advice.code, y.reason]), [when === 'at the press' ? ['checking', 'not-on-chain'] : ['saved', 'landed-untold']]); if (when === 'at the press') x.block();
    held(await p.c.vote('yes')); assert.deepEqual([await x.books(), (await p.s.guard.pending()).entries.length], [[1, 1], 0], when);
    assert.equal((await p.c.vote('yes')).ok, true); assert.deepEqual(await x.books(), [2, 2]); p.s.stop();
  }
  // c) another request (other arguments, another circuit) is not held and says the earlier one is on chain too; the first one still is, later
  for (const other of [(c: any) => c.vote('no'), (c: any) => c.vote('yes', 1n), (c: any) => c.reveal()]) for (const first of [true, false]) {
    const x = await setup(); await x.cut('yes'); if (first) x.block(); const p = await x.open(); x.block();
    const r = await other(p.c) as CallOutcome; assert.equal(r.ok, true); assert.deepEqual([r.earlier?.outcome, r.earlier?.circuitId, r.earlier?.advice.code, bare(r.earlier?.advice.text), await x.books()], ['stored', 'vote', 'saved', SAY.earlierLanded.ko, [2, 2]]);
    const r2 = await other(p.c) as CallOutcome; assert.deepEqual([r2.ok, r2.earlier, await x.books()], [true, undefined, [3, 3]], 'said once');
    p.s.stop(); const q = await x.open(); assert.deepEqual(q.s.recovered.map((y) => y.reason), ['landed-untold']); held(await q.c.vote('yes')); assert.deepEqual(await x.books(), [3, 3]);
    assert.equal((await q.c.vote('yes')).ok, true); assert.deepEqual([await x.books(), (await q.s.guard.pending()).entries.length], [[4, 4], 0]); q.s.stop();
  }
  ok('I50 the same request pressed again: held once and says so (already-done, sendAgain false), in one page and after a reload, whoever settled it; then it goes; other arguments or another circuit go at once, and the untold one is still held later');
  // d) "told" is a person's word: neither recovered nor onChange is; acknowledge() is, also for one another request went past
  for (const past of [false, true]) {
    const wake: (() => void)[] = []; (globalThis as any).addEventListener = (t: string, f: () => void) => { if (t === 'online') wake.push(f); }; // what a browser sends when the network is back
    const seen: any[] = []; const x = await setup({ watchMinMs: 5, onChange: (rs) => seen.push(...rs) }); delete (globalThis as any).addEventListener;
    edit(x.io, (w) => { w.landOnSubmit = false; }); notOk(await x.c.vote('yes')); x.block();
    for (let k = 0; k < 400 && !seen.some((y) => y.reason === 'landed-untold'); k++) { wake.forEach((f) => f()); await new Promise((r) => setTimeout(r, 5)); }
    const row = seen.find((y) => y.reason === 'landed-untold'); assert.deepEqual([row.advice.code, typeof row.acknowledge], ['saved', 'function']);
    if (past) { assert.equal((await x.c.vote('no')).ok, true); await row.acknowledge(); await row.acknowledge(); }
    else held(await x.c.vote('yes'));
    const n = (await x.books())[0]; assert.equal((await x.c.vote('yes')).ok, true); assert.deepEqual([await x.books(), (await x.s.guard.pending()).entries.length], [[n + 1, n + 1], 0]); x.s.stop();
  }
  // e) two tabs: the one that settled it says nothing about the other's person; whichever is pressed first is held, the next one goes
  { const x = await setup(); await x.cut('yes'); const a = await x.open(), b = await x.open(); x.block(); await a.s.recover(); await b.s.recover();
    const both = await Promise.all([a.c.vote('yes'), b.c.vote('yes')]); assert.deepEqual([both.filter((r) => r.ok).length, await x.books()], [0, [1, 1]], 'pressed in both at once: neither is sent');
    assert.equal(both.filter((r) => !r.ok && r.status === 'already-done').length, 1); await new Promise((r) => setTimeout(r, 200)); /* (I206: the tab that said it writes that down a moment later) */ assert.equal(both[0].ok || both[0].status, 'already-done'); held(await b.c.vote('yes')); /* (I352: it was turned away and nobody told it there) */ assert.equal((await b.c.vote('yes')).ok, true); assert.deepEqual(await x.books(), [2, 2]); a.s.stop(); b.s.stop(); }
  // f) it never landed: nothing to hold, the same press goes at once
  { const x = await setup(); await x.cut('yes'); edit(x.io, (w) => { w.mempool = {}; w.landOnSubmit = true; w.chainTime += 3_600_000; }); const p = await x.open(); assert.deepEqual(p.s.recovered.map((y) => y.advice.code), ['did-not-land']);
    assert.equal((await p.c.vote('yes')).ok, true); assert.deepEqual(await x.books(), [1, 1]); p.s.stop(); }
  // g) the page died between saving the private state and removing the entry: nobody was told, so it is held (and not saved twice)
  { const x = await setup(); const rm = x.d.journal.remove.bind(x.d.journal); x.d.journal.remove = async () => { throw new Error('the page died here'); }; await x.c.vote('yes'); await x.s.stop(); x.d.journal.remove = rm; assert.deepEqual(await x.books(), [1, 1]);
    const p = await x.open(); held(await p.c.vote('yes')); assert.deepEqual(await x.books(), [1, 1]); p.s.stop(); }
  ok('I50 told = the press itself or acknowledge(): recovered / onChange are not; two tabs pressed at once: neither is sent; never landed -> the same press goes; died between saving and telling -> held, saved once');
}

// ---- 4e'. I55: what the circuit returned is not lost with the page: recovered, onChange, earlier, the press that is told; until acknowledge()
{
  const PAID = { receipt: new Uint8Array([7, 7]), nth: 2n ** 70n, lines: [{ secret: 'receipt-4711' }] }; const wake: (() => void)[] = [], seen: any[] = [];
  const online = () => { (globalThis as any).addEventListener = (t: string, f: () => void) => { if (t === 'online') wake.push(f); }; };
  online(); const x = await setup({ watchMinMs: 5, onChange: (rs) => seen.push(...rs) }); x.hooks.returns = { value: PAID };
  const first = await x.c.vote('direct'); assert.ok(first.ok); assert.deepEqual(first.result.result, PAID);
  await x.cut('yes'); x.block(); online(); const p = await x.open(); delete (globalThis as any).addEventListener;
  const [r] = p.s.recovered; assert.deepEqual([r.advice.code, r.result, 'resultMissing' in r], ['saved', PAID, false]); assert.deepEqual((await p.s.recover())[0].result, PAID, 'again until it is told');
  x.hooks.returns = { value: 'of no' }; const other = await p.c.vote('no'); assert.ok(other.ok); assert.deepEqual([other.result.result, other.earlier?.result], ['of no', PAID]);
  const same = held(await p.c.vote('yes')); assert.deepEqual(same.earlier!.result, PAID, 'the press that is told'); assert.deepEqual(await p.s.recover(), []);
  for (const y of [same, same.earlier, same.error, (same.error as any).settled, r, p.s.recovered, seen]) assert.ok(!JSON.stringify(y).includes('receipt-4711'), 'not in what an app logs, and no bigint for JSON to stumble over');
  // onChange, in the page that was told "checking"
  edit(x.io, (w) => { w.landOnSubmit = false; }); x.hooks.returns = { value: PAID }; notOk(await p.c.vote('late')); seen.length = 0; x.block();
  for (let k = 0; k < 400 && !seen.some((y) => y.reason === 'landed-untold'); k++) { wake.forEach((f) => f()); await new Promise((q) => setTimeout(q, 5)); }
  const row = seen.find((y) => y.reason === 'landed-untold'); assert.deepEqual(row.result, PAID); await row.acknowledge(); assert.deepEqual(await p.s.recover(), []); p.s.stop();
  // one the journal cannot carry: the call goes, and only its absence is told; nothing returned is a value; a call still open has none
  for (const [value, want] of [[{ k: undefined }, { resultMissing: 'not-encodable' }], [new Map([['k', 1n]]), { result: new Map([['k', 1n]]) }], [undefined, { result: undefined }], [[], { result: [] }]] as const) {
    const y = await setup(); y.hooks.returns = { value }; await y.cut('yes'); const q = await y.open(); const [w] = q.s.recovered; assert.ok(!('result' in w) && !('resultMissing' in w), 'not on chain yet');
    y.block(); const [z] = await q.s.recover(); assert.deepEqual({ ...('result' in z ? { result: z.result } : {}), ...('resultMissing' in z ? { resultMissing: z.resultMissing } : {}) }, want); assert.equal(z.advice.code, 'saved'); assert.deepEqual(await y.books(), [1, 1]); q.s.stop(); }
  ok('I55 the return value of a request that was cut off: in recovered, onChange, earlier and the press that is told, until acknowledge(); not in errors or advice; one the journal cannot carry -> resultMissing, and the request still goes');
}

// ---- 4e''. I56: a contract without private state: join() without privateStateId needs nothing stored and stores nothing; its requests are guarded one by one
{
  const PLAIN = { contractAddress: ADDR, compiledContract: { name: 'Board' } }; const io = memoryWorld(), d = device(io); const told: unknown[] = [];
  const open = async (hooks: Hooks = {}) => {
    const chain = fakeChain(io), env: StartEnvironment = { journal: d.journal, liveness: nodeLiveness(), locks: d.locks, levelFactory: () => d.db, password: () => PW, chain, sdk: fakeSdk(io, hooks), find: fakeFind(d.finds), timing: { waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 0 } };
    const s = await startCallGuard({ backup: 'remind', providers: fakeProviders(io, hooks), name: 'unit-dapp', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'ko', onBackup: (a) => told.push(a) }, env);
    const j = await s.join(PLAIN); assert.ok(j.ok, JSON.stringify(j)); assert.ok(!('privateStateId' in j.contract)); return { s, c: j.contract.callTx, contract: j.contract };
  };
  const landed = () => Object.keys(io.read().landed).length, land = () => edit(io, (w) => { for (const id of Object.keys(w.mempool)) { w.landed[id] = Object.keys(w.landed).length + 1; delete w.mempool[id]; } });
  let x = await open(); const both = await Promise.all([x.c.vote('a'), x.c.vote('b'), x.c.reveal()]); assert.ok(both.every((r) => r.ok), JSON.stringify(both)); assert.equal(landed(), 3);
  // cut off: only that request waits; the row says so without "saved on this device"; held once after a reload, then goes
  edit(io, (w) => { w.landOnSubmit = false; }); const cut = notOk(await x.c.vote('a')); assert.deepEqual([cut.status, cut.advice.code], ['waiting', 'checking']); x.s.stop(); edit(io, (w) => { w.landOnSubmit = true; });
  x = await open(); assert.ok((await x.c.vote('b')).ok); const open1 = notOk(await x.c.vote('a')); assert.equal(open1.status, 'waiting'); land(); x.s.stop();
  x = await open(); const [row] = x.s.recovered; assert.deepEqual([row.outcome, row.reason, row.advice.code, bare(row.advice.text), row.sendAgain, row.circuitId, row.result], ['stored', 'landed-untold', 'saved', SAY.landedPlain.ko, false, 'vote', ['vote']]);
  const n = landed(); assert.ok((await x.c.vote('b')).ok); held(await x.c.vote('a')); assert.equal(landed(), n + 1); assert.ok((await x.c.vote('a')).ok); assert.deepEqual([landed(), await x.s.recover()], [n + 2, []]); x.s.stop();
  // refused, though it was relayed: told once; and one pressed again before that showed: twice, said so, acknowledge() ends it
  const h: Hooks = { refuse: 'after-relay' }; edit(io, (w) => { w.landOnSubmit = false; }); x = await open(h); assert.equal(notOk(await x.c.vote('r')).status, 'refused'); land(); let r = notOk(await x.c.vote('r')); assert.deepEqual([r.status, r.advice.code, bare(r.advice.text)], ['already-done', 'refused-landed', SAY.refusedLandedPlain.ko]);
  assert.equal(notOk(await x.c.vote('r')).status, 'refused'); const late = io.read().mempool; edit(io, (w) => { w.mempool = {}; w.landOnSubmit = true; }); delete h.refuse; assert.ok((await x.c.vote('r')).ok); edit(io, (w) => { w.mempool = late; }); land();
  const [twice] = await x.s.recover(); assert.deepEqual([twice.outcome, twice.advice.kind, twice.advice.code, bare(twice.advice.text)], ['stored', 'show', 'double-landing', SAY.twicePlain.ko]); await twice.acknowledge!(); assert.deepEqual(await x.s.recover(), []);
  // nothing of it on this device: no state, no signing key, no reminder; no file to make either, and one of another contract says what it lacks
  assert.deepEqual([(await x.s.vault.list()).entries, await x.s.vault.listSigningKeys()], [[], []]); await new Promise((q) => setTimeout(q, 20)); assert.ok(told.every((a) => a === null), JSON.stringify(told)); assert.equal((await x.s.makeBackup()).advice.code, 'state-missing');
  const st = await x.s.joinAsNew(SPEC, { votes: 0 }); assert.ok(st.ok); edit(io, (w) => { w.landOnSubmit = false; }); notOk(await x.c.vote('open')); const b = await x.s.makeBackup(); assert.ok(b.ok); assert.equal(b.advice.code, 'backup-made'); land(); await x.s.recover(); await Promise.all((await x.s.recover()).map((q) => q.acknowledge?.()));
  assert.ok((await x.s.joinAsNew(PLAIN, undefined)).ok);
  await assert.rejects(x.s.joinAsNew(PLAIN, { votes: 0 }), /privateStateId/); await assert.rejects(x.s.join({ ...PLAIN, privateStateId: '' }), /privateStateId/); x.s.stop();
  assert.equal(adviceForOutcome('undecidable', COIN, { lang: 'ko', scope: COIN, recover: async () => {} }, { plain: true }).advice.text, SAY.partlyPlain.ko);
  ok('I56 a contract without private state: join() on an empty device, requests side by side; one that was cut off holds only itself, once; refused and landed is told; nothing stored, no reminder; the backup holds it (I200)');
}

// ---- 4f. I47 (independent review 2026-12-23): a locked wallet refuses the send again. Opening it and pressing again is the way out
{
  const told: any[] = [], x = await setup({ resend: true, waitMs: 400, watchMinMs: 5, onChange: (rs) => told.push(...rs) }); edit(x.io, (w) => { w.landOnSubmit = false; }); notOk(await x.c.vote('yes')); x.s.stop();
  edit(x.io, (w) => { w.mempool = {}; w.landOnSubmit = true; }); // it was never relayed
  x.hooks.refuse = 'before'; const p = await x.open(); // locked: the start sends the same bytes again, and the wallet says no
  assert.deepEqual(p.s.recovered.map((y) => y.advice.code), ['checking']); await new Promise((q) => setTimeout(q, 60)); // (I300: the start does not wait for the wallet either; its answer is said when it comes)
  assert.deepEqual(told.filter((y) => y.advice.kind === 'show').map((y) => [y.outcome, y.reason, y.advice.kind, y.advice.code, bare(y.advice.text), y.sendAgain]), [['pending', 'hand-over-refused', 'show', 'wallet-refused', SAY.handOverRefused.ko, true]]); oneSentence(told[0].advice);
  for (let i = 0; i < 5; i++) { const t = performance.now(); const r = notOk(await p.c.vote('yes')); assert.deepEqual([r.status, r.advice.code, bare(r.advice.text), r.sendAgain], ['refused', 'wallet-refused', SAY.handOverRefused.ko, true]); assert.ok(performance.now() - t < 300, 'a refusal ends the wait'); }
  assert.deepEqual(await x.books(), [0, 0]);
  delete x.hooks.refuse; // opened
  held(await p.c.vote('yes')); assert.deepEqual([await x.books(), (await p.s.guard.pending()).entries.length], [[1, 1], 0], 'the same transaction, once');
  assert.equal((await p.c.vote('yes')).ok, true); assert.deepEqual(await x.books(), [2, 2]); p.s.stop();
  ok('I47 a locked wallet refused the request being sent on, 6 times: each says open your wallet and press again; opened and pressed -> the same transaction lands, once, and the press says so');
}

// ---- 4g. I47 (independent review 2026-12-23, MUST 1): refused late, after this page had answered "checking"; then something else is pressed
{
  const shown = (r: CallOutcome) => (r.ok ? [bare(r.earlier?.advice.text)] : [bare(r.advice.text), r.sendAgain, r.status]);
  /** 'yes' is handed over, the wallet is silent (checking), and then it refuses; the bytes were relayed or not. */
  const late = async (relayed: boolean, extra: Parameters<typeof setup>[0] = {}) => {
    const x = await setup({ resend: true, ...extra }); let no!: (e: unknown) => void; const answer = new Promise((_, j) => { no = j; }); answer.catch(() => {}); x.hooks.answer = answer; edit(x.io, (w) => { w.landOnSubmit = false; });
    assert.deepEqual(shown(await x.c.vote('yes')), [SAY.walletSilent.ko, false, 'waiting']); const pool = Object.keys(x.io.read().mempool);
    delete x.hooks.answer; edit(x.io, (w) => { if (!relayed) w.mempool = {}; w.landOnSubmit = true; });
    no(Object.assign(new Error('User rejected'), { type: 'DAppConnectorAPIError', code: 'Rejected' })); await new Promise((r) => setTimeout(r, 20));
    return { ...x, sends: x.handed(), land: () => edit(x.io, (w) => { for (const id of pool) w.landed[id] = 99; w.mempool = {}; }) };
  };
  // a) another request: the refused one is not sent on for it, this one goes, and the result says what became of the other
  { const x = await late(false); const r = await x.c.vote('no'); assert.equal(r.ok, true, JSON.stringify(r)); assert.deepEqual([shown(r), r.earlier?.sendAgain, r.earlier?.circuitId, x.handed() - x.sends, await x.books()], [[SAY.earlierGivenUp.ko], true, 'vote', 1, [1, 1]]);
    assert.deepEqual((await x.s.recover()).map((y) => [y.outcome, y.advice.kind, bare(y.advice.text), y.sendAgain]), [['pending', 'auto', SAY.refusedAside.ko, false]]); assert.equal((await x.c.reveal()).earlier, undefined, 'said once'); x.s.stop(); }
  // b) the same request: the same transaction goes on
  { const x = await late(false); const r = await x.c.vote('yes'); held(r); assert.deepEqual([x.handed() - x.sends, await x.books()], [1, [1, 1]]); x.s.stop(); }
  // c) it had been relayed after all. In a block before the other press: saved, and both count. While the other one is being proved: that one is not sent
  { const x = await late(true); x.land(); const r = await x.c.vote('no'); assert.deepEqual([shown(r), x.handed() - x.sends, await x.books()], [[SAY.earlierLanded.ko], 1, [2, 2]]); x.s.stop(); }
  { const x = await late(true); x.hooks.nextState = (cur) => { x.land(); return { ...cur, votes: cur.votes + 1 }; }; const r = await x.c.vote('no'); delete x.hooks.nextState;
    assert.deepEqual([shown(r), x.handed() - x.sends, await x.books()], [[SAY.refusedLandedOther.ko, true, 'not-sent'], 0, [1, 1]]); assert.equal((await x.c.vote('no')).ok, true, 'pressed again, as it says'); assert.deepEqual(await x.books(), [2, 2]); x.s.stop(); }
  ok('I47 refused after the page had said "checking", then another request: only that one is sent, and `earlier` says the first was given up; the same request goes on as the same transaction');
}

// ---- 4b. a store made on another network: join and joinAsNew are refused (store-other-network), nothing is lost (ACCEPTANCE-RC3 #9)
{
  const io = memoryWorld(); const d = device(io);
  let s = await d.start();
  await s.joinAsNew(SPEC, { votes: 0, secret: 'mine' });
  s.stop();
  s = await d.start({}, { networkId: 'preview' }); // the wallet is on another one (such a page opens stores of other names, I281; here it is given the same ones: the vault looks as well)
  const j = await s.join(SPEC);
  assert.equal(j.ok, false, 'a state of another network is not attached: a call sent on this network could never be saved');
  if (!j.ok) { assert.equal(j.advice.code, 'store-other-network'); assert.equal(j.advice.kind, 'show'); oneSentence(j.advice); }
  const OTHER = { ...SPEC, contractAddress: 'b2'.repeat(32) };
  const n = await s.joinAsNew(OTHER, { votes: 0, secret: 'new' });
  assert.equal(n.ok, false);
  if (!n.ok) { assert.equal(n.advice.code, 'store-other-network'); assert.equal(n.advice.kind, 'show'); oneSentence(n.advice); }
  assert.equal(await s.vault.forContract(OTHER.contractAddress).get(PSID), null, 'nothing written');
  s.stop();
  s = await d.start();
  assert.equal((await s.join(SPEC)).ok, true, 'back on its own network the stored state opens');
  s.stop();
  // I245: the network itself was made anew under its name: no wallet can be switched back, so the start says it (test/aside.unit.ts has the way on)
  edit(io, (w) => { w.genesis = 'cd'.repeat(32); });
  await assert.rejects(d.start(), (e: any) => { oneSentence(e.advice); return e instanceof StartError && e.advice.code === 'store-other-network' && e.advice.text.startsWith(SAY.networkReset.en); });
  edit(io, (w) => { delete w.genesis; }); s = await d.start(); assert.equal((await s.join(SPEC)).ok, true); s.stop();
  ok('another network: join -> store-other-network (show), opens again on its own network; joinAsNew -> store-other-network (show), nothing written');
}

// ---- 5. watch: onChange gets the recoveries with advice
{
  const io = memoryWorld(); const d = device(io);
  const seen: any[][] = [];
  const s = await startCallGuard({ backup: 'remind', providers: fakeProviders(io), name: 'unit-dapp', indexerUri: 'http://x', lang: 'ko', onChange: (rs) => seen.push(rs) },
    { journal: d.journal, liveness: nodeLiveness(), locks: d.locks, levelFactory: () => d.db, password: () => PW, chain: fakeChain(io), sdk: fakeSdk(io), find: fakeFind() });
  for (let i = 0; i < 50 && !seen.length; i++) await new Promise((r) => setTimeout(r, 10));
  s.stop();
  assert.ok(seen.length >= 1, 'onChange called by the watch'); assert.deepEqual(seen[0], []);
  ok('watch: onChange called (first pass, [] on an empty device); stop() ends it');
}

// ---- 5a. onChange as docs/START.md wires it: after "checking" the outcome is shown and the button comes back, whatever the outcome
{
  /** START.md's onChange and vote(), over a page that only keeps what it shows. */
  const page = async (extra: Parameters<typeof setup>[0] = {}) => {
    const ui = { said: [] as string[], disabled: false, rows: [] as any[][] };
    const wake: (() => void)[] = []; (globalThis as any).addEventListener = (t: string, f: () => void) => { if (t === 'online') wake.push(f); }; // the watch asks again after some seconds; 'online' makes it ask now
    const x = await setup({ watchMinMs: 5, resend: true, ...extra, onChange: (rs) => { ui.rows.push(rs); for (const r of rs) if (r.advice.kind === 'show') ui.said.push(bare(r.advice.text)); ui.disabled = rs.some((r) => r.advice.kind === 'auto'); } });
    delete (globalThis as any).addEventListener; const look = async () => { wake.forEach((f) => f()); await new Promise((r) => setTimeout(r, 30)); };
    const press = async (...a: unknown[]) => { const r = await x.c.vote(...a); ui.disabled = !r.ok && !r.sendAgain && r.status !== 'already-done'; if (!r.ok) ui.said.push(bare(r.advice.text)); else if (r.earlier) ui.said.push(bare(r.earlier.advice.text)); return r; };
    const until = async (is: () => boolean, why: string) => { for (let i = 0; i < 100; i++) { if (is()) return; await look(); } assert.fail(`${why}: ${JSON.stringify([ui.said, ui.disabled])}`); };
    return { ...x, ui, press, until, look };
  };
  const text = (c: AdviceCode) => textOf(c, 'ko');
  const slow = (x: { io: WorldIo }) => edit(x.io, (w) => { w.landOnSubmit = false; });
  // a) it lands; b) it can no longer land; c) the wallet refuses late: each time one sentence, and the button is back
  for (const [end, act] of [['saved', (x: any) => x.block()], ['did-not-land', (x: any) => edit(x.io, (w) => { w.mempool = {}; w.landOnSubmit = true; w.chainTime += 3_600_000; })]] as const) {
    const x = await page(); slow(x); await x.press('yes'); assert.deepEqual([x.ui.said, x.ui.disabled], [[text('checking')], true]); await x.look(); assert.equal(x.ui.disabled, true, 'still open: still off');
    act(x); await x.until(() => !x.ui.disabled, end); assert.deepEqual(x.ui.said, [text('checking'), text(end)]);
    await x.look(); await x.look(); assert.equal(x.ui.said.length, 2, 'said once'); x.s.stop();
  }
  { const x = await page(); let no!: (e: unknown) => void; const answer = new Promise((_, j) => { no = j; }); answer.catch(() => {}); x.hooks.answer = answer; slow(x); await x.press('yes'); assert.deepEqual([x.ui.said, x.ui.disabled], [[SAY.walletSilent.ko], true]);
    delete x.hooks.answer; edit(x.io, (w) => { w.mempool = {}; w.landOnSubmit = true; }); no(Object.assign(new Error('locked'), { type: 'DAppConnectorAPIError', code: 'Rejected' }));
    await x.until(() => !x.ui.disabled, 'refused late'); assert.deepEqual(x.ui.said, [SAY.walletSilent.ko, SAY.handOverRefused.ko]);
    // d) then another request, which does not land at once: the refused one, aside now, neither keeps the button off nor speaks again
    slow(x); await x.press('no'); assert.equal(x.ui.disabled, true); const n = x.ui.said.length; x.block(); await x.until(() => !x.ui.disabled, 'the other one'); assert.deepEqual(x.ui.said.slice(n), [text('saved')]);
    assert.equal((await x.press('maybe')).ok, true); assert.deepEqual([x.ui.said.slice(n + 1), x.ui.disabled, await x.books()], [[SAY.earlierLanded.ko], false, [2, 2]], 'onChange is not a person: the next result says it once more'); await x.look(); assert.equal(x.ui.disabled, false); x.s.stop(); }
  // e) an outcome nobody confirmed stays in the journal (landed-untold), but is not said again when a newer request is open or done
  { const x = await page(); slow(x); await x.press('yes'); x.block(); await x.until(() => !x.ui.disabled, 'first'); slow(x); await x.press('no'); await x.look(); assert.deepEqual([x.ui.said.filter((y) => y === text('saved')).length, x.ui.disabled], [1, true]);
    x.block(); await x.until(() => !x.ui.disabled, 'second'); assert.equal(x.ui.said.filter((y) => y === text('saved')).length, 2, 'one for each'); assert.ok(x.ui.rows.every((rs) => rs.every((r) => r.outcome !== 'busy'))); x.s.stop(); }
  // f) `recovered` was shown: onChange does not say the same again; an app that did not read it hears it from onChange
  for (const reads of [true, false]) { const w = await setup({ resend: true }); slow(w); notOk(await w.c.vote('yes')); w.s.stop(); w.block(); const said: string[] = [];
    const s = await startCallGuard({ backup: 'remind', providers: fakeProviders(w.io, w.hooks), name: 'unit-dapp', indexerUri: 'http://x', lang: 'ko', onChange: (rs) => { for (const r of rs) said.push(bare(r.advice.text)); } }, { journal: w.d.journal, liveness: nodeLiveness(), locks: w.d.locks, levelFactory: () => w.d.db, password: () => PW, chain: fakeChain(w.io), sdk: fakeSdk(w.io, w.hooks), find: fakeFind(), timing: { waitMs: 30, pollMs: 2, watchMinMs: 5 } });
    if (reads) for (const r of s.recovered) said.push(bare(r.advice.text)); await new Promise((r) => setTimeout(r, 60)); assert.deepEqual(said, [text('saved')], `recovered read: ${reads}`); s.stop(); }
  // g) an error nobody knows, with nothing left open: onChange follows, so the button is not off for good
  { const x = await page(); await x.look(); const n = x.ui.rows.length; const real = x.d.locks.request; (x.d.locks as any).request = (name: string, ...a: any[]) => (/backup/.test(name) ? (real as any).call(x.d.locks, name, ...a).then(() => { throw new Error('out of the blue'); }) : (real as any).call(x.d.locks, name, ...a)); // (after the request: one before it is "not sent")
    const r = await x.press('yes'); (x.d.locks as any).request = real; assert.deepEqual([r.ok, r.ok || r.advice.code, x.ui.disabled], [false, 'unknown', true]); for (let i = 0; i < 200 && x.ui.disabled; i++) await new Promise((y) => setTimeout(y, 5));
    assert.equal(x.ui.disabled, false); assert.ok(x.ui.rows.length > n);
    const again = await x.press('yes'); assert.deepEqual([again.ok, again.ok || again.status], [false, 'already-done'], 'I322: it landed and nobody was told, so the same press is not sent'); assert.equal((await x.press('yes')).ok, true); x.s.stop(); }
  ok("onChange as START.md wires it: after checking, landed / did not land / refused late -> the outcome is said once and the button is back; a refused one set aside does not hold it; an old outcome is not the last word on a newer request; what `recovered` said is not said twice; an unknown error does not keep the button off");
}

// ---- 5a'. I54: nothing was handed over yet after a while: said so, with cancel(); what was cancelled never goes
{
  const text = (c: AdviceCode) => textOf(c, 'ko'); const never = () => new Promise(() => {});
  const page = async (extra: Parameters<typeof setup>[0] = {}) => {
    const ui = { said: [] as string[], rows: [] as any[][], cancel: null as null | (() => Promise<void>), off: false };
    const x = await setup({ stallMs: 20, resend: true, ...extra, onChange: (rs) => { ui.rows.push(rs); for (const r of rs) if (r.advice.kind === 'show') ui.said.push(bare(r.advice.text)); ui.cancel = rs.find((r) => r.cancel)?.cancel ?? null; ui.off = rs.some((r) => r.advice.kind === 'auto'); } });
    const shown = async (is: () => boolean, why: string) => { for (let i = 0; i < 400; i++) { if (is()) return; await new Promise((r) => setTimeout(r, 5)); } assert.fail(`${why}: ${JSON.stringify(ui.said)}`); };
    return { ...x, ui, shown };
  };
  for (const [step, sentence] of [['prove', text('not-sent-yet')], ['balance', SAY.walletWaiting.ko]] as const) {
    const x = await page(); let answer!: (v?: unknown) => void; x.hooks[step] = new Promise((r) => { answer = r; });
    const press = x.c.vote('yes'); await x.shown(() => !!x.ui.cancel, step); assert.deepEqual([x.ui.said, x.ui.off], [[sentence], false]);
    const row = x.ui.rows.at(-1)![0]; assert.deepEqual([row.circuitId, row.outcome, row.sendAgain, row.advice.code, row.advice.kind], ['vote', 'busy', false, 'not-sent-yet', 'show']); oneSentence(row.advice);
    const second = notOk(await x.c.vote('no')); assert.deepEqual([second.status, second.advice.code], ['waiting', 'previous-call-open']);
    await x.ui.cancel!(); const r = notOk(await press); assert.deepEqual([r.status, r.advice.code, r.sendAgain, r.advice.kind], ['not-sent', 'cancelled', true, 'show']); oneSentence(r.advice);
    assert.deepEqual([x.ui.cancel, x.ui.rows.at(-1), await x.books()], [null, [], [0, 0]], 'the cancel button goes, nothing was sent');
    delete x.hooks[step]; assert.equal((await x.c.vote('yes')).ok, true, 'the same request at once'); let asked = 0; x.hooks.asked = () => { asked++; }; answer(); await new Promise((r) => setTimeout(r, 20)); assert.equal(asked, 0, 'no wallet window for a cancelled request'); assert.deepEqual(await x.books(), [1, 1], 'the late answer sends nothing'); x.s.stop();
  }
  { // it answers after all, before anybody cancelled: the button goes and the request goes; a cancel that comes then says "too late"
    const x = await page(); let answer!: (v?: unknown) => void; x.hooks.balance = new Promise((r) => { answer = r; }); edit(x.io, (w) => { w.landOnSubmit = false; });
    const press = x.c.vote('yes'); await x.shown(() => !!x.ui.cancel, 'told'); const cancel = x.ui.cancel!; answer(); await x.shown(() => !x.ui.cancel, 'handed over'); const n = x.ui.said.length;
    await cancel(); assert.deepEqual([x.ui.said.slice(n), x.ui.rows.at(-1)![0].cancel], [[text('cancel-too-late')], undefined]); oneSentence(x.ui.rows.at(-1)![0].advice);
    x.block(); const r = await press; assert.equal(r.ok, true, 'and it lands'); assert.deepEqual(await x.books(), [1, 1]); const m = x.ui.rows.length; await cancel(); assert.equal(x.ui.rows.length, m, 'over: its own press has said how it ended'); x.s.stop(); }
  { // the journal takes nothing: this page runs the request, so it is stopped all the same (I325; a lock that is not free: test/race.unit.ts); nothing left after a reload
    const x = await page(); x.hooks.prove = never(); void x.c.vote('yes'); await x.shown(() => !!x.ui.cancel, 'told'); const put = x.d.journal.put.bind(x.d.journal); (x.d.journal as any).put = async () => { throw new Error('EIO'); };
    await x.ui.cancel!(); assert.equal(x.ui.cancel, null); (x.d.journal as any).put = put; await x.s.recover(); assert.equal((await x.d.journal.list()).entries.length, 0); assert.deepEqual(await x.books(), [0, 0]); x.s.stop(); }
  { const x = await page({ stallMs: 0 }); x.hooks.prove = new Promise((r) => { setTimeout(r, 60); }); assert.equal((await x.c.vote('yes')).ok, true); assert.deepEqual(x.ui.said, [], 'not told when it is off'); x.s.stop(); }
  ok('I54 the proof or the wallet does not answer: "not sent yet" with cancel(); cancelled: not sent, the late answer changes nothing, the same request can be pressed at once; handed over: "too late", and it goes on');
}

// ---- 5b. ACCEPTANCE-RC3: startCallGuard() that cannot start says one thing to do (was: a bare throw)
{
  const cannot = async (what: string, run: () => Promise<unknown>, code: AdviceCode) => {
    const e: any = await run().then((s: any) => { s?.stop?.(); return null; }, (x) => x);
    assert.ok(e instanceof StartError, `${what}: ${e}`); assert.equal(e.advice.code, code, `${what}: ${e.message}`); assert.equal(e.advice.kind, 'show'); oneSentence(e.advice);
    assert.ok(e.cause !== undefined && e.name === 'StartError', what); return e as StartError;
  };
  const io = memoryWorld(); const d = device(io);
  const s = await d.start(); assert.ok((await s.joinAsNew(SPEC, { votes: 0, secret: 'mine' })).ok); s.stop();
  const withKey = (getCoinPublicKey: () => unknown) => startCallGuard({ backup: 'remind', providers: { ...fakeProviders(io), walletProvider: { getCoinPublicKey } }, name: 'unit-dapp', indexerUri: 'http://x', lang: 'en' },
    { journal: d.journal, liveness: nodeLiveness(), locks: d.locks, levelFactory: () => d.db, password: () => PW, chain: fakeChain(io), sdk: fakeSdk(io), find: fakeFind() });
  await cannot('locked wallet', () => withKey(() => { throw new Error('wallet locked'); }), 'wallet-locked');
  for (const none of [undefined, null, '', ' ']) await cannot(`no account: ${none}`, () => withKey(() => none), 'wallet-locked');
  await cannot('disconnected wallet', () => withKey(async () => { throw Object.assign(new Error('x'), { type: 'DAppConnectorAPIError', code: 'Disconnected' }); }), 'wallet-locked');
  const other = await cannot('device secret changed', () => d.start({}, undefined, { password: () => 'Another-Device-Secret!7Kp' }), 'device-secret-changed');
  assert.equal((other.cause as Error).name, 'PrivateStateDecryptionError'); assert.match(other.advice.text, /do not clear/);
  await cannot('no IndexedDB (this is Node, no replacements given)', () => startCallGuard({ backup: 'remind', providers: fakeProviders(io), name: 'x', indexerUri: 'http://x', lang: 'en' }), 'storage-unavailable');
  await cannot('the device secret cannot be stored', () => d.start({}, undefined, { password: async () => { throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); } }), 'storage-full');
  await cannot('the journal does not open', () => d.start({}, undefined, { journal: Object.assign(new MemoryJournalStore(), { list: async () => { throw new Error('closed'); } }) }), 'start-failed');
  const ko = await cannot('in Korean', () => startCallGuard({ backup: 'remind', providers: { ...fakeProviders(io), walletProvider: { getCoinPublicKey: () => undefined } }, name: 'x', indexerUri: 'http://x', lang: 'ko' }), 'wallet-locked'); assert.match(ko.advice.text, /지갑을 열고/);
  const again = await d.start(); const j = await again.join(SPEC); assert.ok(j.ok, 'with the wallet and the secret back, the stored state opens: nothing was removed'); again.stop();
  // I23: one entry that breaks an invariant does not keep the app from starting; its own row says so
  const r = await (async () => { const x = await d.start({ afterSubmit: () => { edit(io, (w) => { w.offline = true; }); } }); const c = await x.join(SPEC); assert.ok(c.ok); if (c.ok) notOk(await c.contract.callTx.vote(1)); x.stop(); edit(io, (w) => { w.offline = false; });
    const e = (await d.journal.list()).entries[0]; await d.journal.put({ ...e, nextHash: 'f'.repeat(64) }); const y = await d.start(); y.stop(); return y.recovered; })();
  assert.deepEqual(r.map((x) => [x.outcome, x.reason, x.advice.code, x.sendAgain]), [['offline', 'invariant', 'stopped', false]], JSON.stringify(r)); assert.equal((await d.journal.list()).entries.length, 1, 'kept');
  ok('ACCEPTANCE-RC3: cannot start -> StartError with one advice: locked / disconnected wallet or no account -> wallet-locked, changed device secret -> device-secret-changed, no storage -> storage-unavailable, else start-failed; nothing removed; an entry that breaks an invariant -> its row says stopped, the app starts');
}

// ---- 5c. ACCEPTANCE-RC3: join() that fails says what to do about that failure (was: join-failed, "try again in a moment", for all)
{
  const io = memoryWorld(); const d = device(io); const s = await d.start(); assert.ok((await s.joinAsNew(SPEC, { votes: 0, secret: 'mine' })).ok);
  const codeOf = (j: JoinResult) => { assert.equal(j.ok, false); const a = (j as Extract<JoinResult, { ok: false }>).advice; oneSentence(a); assert.equal(a.kind, a.code === 'network-down' ? 'auto' : 'show'); return a.code; }; // I630
  const named = (name: string, more: object = {}) => Object.assign(new Error(`${name} (test)`), { name }, more);
  const vault = rawVault(s.vault); const open = vault.open;
  const rows: [unknown, AdviceCode][] = [
    [new V.VaultStateMismatchError('k', 1), 'state-mismatch'], [new V.VaultRaceError('k', null, null), 'changed-elsewhere'], [new V.VaultOfflineError('open()'), 'network-down'],
    [new V.VaultConfigError('scope differs'), 'app-config'], [new V.VaultSigningKeysOffError('setSigningKey'), 'signing-keys-off'], [new V.VaultStateMissingError('k', false, null), 'state-missing'],
    [named('VaultNetworkError', { storedNetwork: { networkId: 'a' }, currentNetwork: { networkId: 'b' } }), 'store-other-network'],
    [named('PrivateStateDecryptionError'), 'device-secret-changed'], [new Error('wrapped', { cause: named('VaultNetworkError') }), 'store-other-network'], [new TypeError('Failed to fetch'), 'network-down'], [new Error('anything else'), 'join-failed'],
  ];
  for (const [error, code] of rows) { vault.open = async () => { throw error; }; const j = await s.join(SPEC); assert.equal(codeOf(j), code, String(error)); assert.equal((j as any).error, error); }
  vault.open = open; assert.equal(new Set(rows.map((r) => r[1])).size, 9);
  for (const c of new Set(rows.map((r) => r[1]))) if (c !== 'join-failed') for (const lang of ['ko', 'en'] as const) assert.ok(!/try again in a moment|잠시 뒤 다시/.test(textOf(c, lang)), c);
  s.stop();
  // what midnight-js says about the contract
  for (const [name, code] of [['ContractNotFoundError', 'wrong-contract'], ['ContractTypeError', 'wrong-contract'], ['VerifierKeyMismatchError', 'wrong-contract'], ['BlankVerifierKeySlotError', 'wrong-contract'], ['InvalidArgumentError', 'app-config'], ['PrivateStateNotFoundError', 'state-missing']] as const) {
    const x = await d.start({}, undefined, { find: async () => { throw named(name); } }); assert.equal(codeOf(await x.join(SPEC)), code, name); x.stop();
  }
  // an address nobody deployed at: findDeployedContract would wait for ever, so it is asked first
  const asked: string[] = []; let state: (n: number) => unknown = () => null; const finds = { n: 0 };
  const at = async (dev = d) => startCallGuard({ backup: 'remind', providers: { ...fakeProviders(io), publicDataProvider: { queryContractState: async (a: string) => { asked.push(a); return state(asked.length); } } }, name: 'unit-dapp', indexerUri: 'http://x', lang: 'en' },
    { journal: dev.journal, liveness: nodeLiveness(), locks: dev.locks, levelFactory: () => dev.db, password: () => PW, chain: fakeChain(io), sdk: fakeSdk(io), find: fakeFind(finds), timing: { watchMinMs: 60_000, contractWaitMs: 100 } });
  let x = await at(); assert.equal(codeOf(await x.join(SPEC)), 'wrong-contract'); assert.deepEqual([asked[0], finds.n], [ADDR, 0]); assert.ok(asked.length >= 2, 'asked again before saying so (a contract deployed moments ago)');
  asked.length = 0; state = (n) => (n < 2 ? null : { data: 1 }); assert.ok((await x.join(SPEC)).ok, 'there after all'); assert.equal(finds.n, 1);
  state = () => { throw named('InvalidArgumentError'); }; assert.equal(codeOf(await x.join(SPEC)), 'wrong-contract');
  state = () => { throw new TypeError('Failed to fetch'); }; assert.equal(codeOf(await x.join(SPEC)), 'network-down'); x.stop();
  const fresh = device(io); x = await at(fresh); state = () => null; assert.equal(codeOf(await x.join(SPEC)), 'wrong-contract', 'nothing stored and nothing deployed there: the address, not a lost backup');
  assert.equal(codeOf(await x.joinAsNew(SPEC, { votes: 0, secret: 'new' })), 'wrong-contract'); assert.equal(await x.vault.forContract(ADDR).get(PSID), null, 'no first state is stored for it');
  state = () => { throw new TypeError('Failed to fetch'); }; assert.equal(codeOf(await x.join(SPEC)), 'state-missing', 'no connection: what this device knows'); state = () => ({}); assert.equal(codeOf(await x.join(SPEC)), 'state-missing'); x.stop();
  ok(`ACCEPTANCE-RC3: join() failures: ${rows.length} kinds (by class name, also as a cause) -> their own advice, join-failed only for the rest; an address nobody deployed at -> wrong-contract, find not called, joinAsNew stores nothing; nothing stored + no such contract -> wrong-contract, not state-missing`);
}
{ // I327: a tab that stood still for longer than a limit: the answer that comes as it wakes counts, and one that does not come still ends it
  const stands = (ms: number) => { for (const end = performance.now() + ms; performance.now() < end;); };
  const woke = answered(new Promise<string>((r) => { setTimeout(() => r('there'), 40); }), 'x', 20); stands(1_100); assert.equal(await woke, 'there');
  const t = performance.now(), never = answered(new Promise(() => {}), 'x', 20); stands(1_100); await assert.rejects(never, { name: 'NoAnswerError' }); assert.ok(performance.now() - t < 1_500); await assert.rejects(answered(new Promise(() => {}), 'x', 20), { name: 'NoAnswerError' });
  ok('I327: a limit that was over while the tab stood still gives the answer a moment more, once');
}

// ---- 5d. ACCEPTANCE-RC3 #9: a call that landed while the store refuses to save it: not "offline, goes on by itself"
{
  const io = memoryWorld(); const d = device(io); const s = await d.start(); const c = await s.joinAsNew(SPEC, { votes: 0, secret: 'mine' }); assert.ok(c.ok);
  const vault = Object.getPrototypeOf(s.vault) as any; const fc = vault.forContract; const named = Object.assign(new Error('this store belongs to another network'), { name: 'VaultNetworkError', storedNetwork: { networkId: 'x' }, currentNetwork: { networkId: 'y' } });
  vault.forContract = (a: string) => ({ ...fc.call(vault, a), set: async () => { throw named; } }); // the vault under the app's view: what the guard writes through
  if (c.ok) {
    const r = notOk(await c.contract.callTx.vote(1)); assert.deepEqual([r.status, r.advice.code, r.advice.kind, r.sendAgain], ['needs-person', 'store-other-network', 'show', false], String((r.error as Error).message));
    assert.equal((r.error as CallNotStoredError).fault, 'VaultNetworkError'); assert.equal((r.error as CallNotStoredError).journal, 'kept');
    const [row] = await s.recover(); assert.deepEqual([row.outcome, row.advice.code, row.sendAgain], ['offline', 'store-other-network', false]);
    const next = notOk(await c.contract.callTx.vote(1)); assert.deepEqual([next.advice.code, next.sendAgain], ['store-other-network', false], 'the next press too');
  }
  s.stop(); const back = await d.start(); assert.deepEqual(back.recovered.map((x) => x.advice.code), ['saved'], 'on its own network again: saved'); assert.equal((await back.vault.forContract(ADDR).get(PSID) as any).votes, 1); back.stop();
  ok("ACCEPTANCE-RC3 #9: the store refuses to save a landed call (VaultNetworkError) -> needs-person / store-other-network (was: waiting / offline), entry kept, the same for recover() and the next press; saved once the store's own network is back");
}

// ---- 6. the table: one advice per outcome and per error class, in both languages
{
  const ctx = (lang: 'ko' | 'en') => ({ lang, scope: COIN, recover: async () => [] });
  const OUT: Outcome[] = ['stored', 'dropped', 'pending', 'offline', 'undecidable', 'conflict', 'busy', 'unreadable', 'foreign'];
  for (const lang of ['ko', 'en'] as const) {
    for (const o of OUT) {
      const { advice, sendAgain } = adviceForOutcome(o, COIN, ctx(lang)); oneSentence(advice);
      assert.equal(sendAgain, o === 'dropped', `${o}: sendAgain only for dropped`);
      if (['conflict', 'undecidable', 'unreadable', 'foreign'].includes(o)) assert.equal(advice.kind, 'show', `${o} is a person's: one sentence`);
      if (['pending', 'offline', 'busy'].includes(o)) assert.equal(advice.kind, 'auto', `${o}: the app may look again without asking`);
    }
    for (const c of ADVICE_CODES) assert.ok(textOf(c, lang).length > 10);
  }
  assert.equal(adviceForOutcome('foreign', 'someone-else', ctx('en')).advice.code, 'other-account');
  assert.equal(adviceForOutcome('foreign', COIN, ctx('en')).advice.code, 'other-network');
  const e = (x: unknown) => adviceForError(x, ctx('en'));
  assert.deepEqual([e(new InvariantError('I1', 'x')).advice.code, e(new InvariantError('I1', 'x')).sendAgain], ['stopped', false]);
  assert.deepEqual([e('a string').advice.code, e('a string').advice.kind, e('a string').sendAgain], ['unknown', 'auto', false]);
  assert.deepEqual([e(new Error('socket hang up')).advice.code, e(new Error('x')).sendAgain], ['unknown', false]);
  assert.ok(StartNotSent === NotSentError && new OldStoreError({ here: ['x'], unsure: [] }).sure, './start gives the classes its documents name');
  assert.deepEqual([e(new NotSentError('x')).advice.code, e(new NotSentError('x')).sendAgain], ['not-sent', true]);
  const cns = new CallNotStoredError({ id: 'i1', circuitId: 'vote', scope: COIN }, 'dropped', 'never landed');
  assert.deepEqual([e(cns).advice.code, e(cns).sendAgain, e(cns).status], ['did-not-land', true, 'did-not-land']);
  const und = new CallNotStoredError({ id: 'i1', circuitId: 'vote', scope: COIN }, 'undecidable', 'FailFallible');
  assert.deepEqual([e(und).advice.code, e(und).status], ['partly-landed', 'needs-person']);
  assert.equal(adviceForOutcome('undecidable', COIN, { lang: 'en', scope: COIN, recover: async () => {} }, { reason: 'cross-era' }).advice.text, SAY.beforeUpgrade.en); // I244: from before an upgrade: nothing says "in part"
  // S8 rows of the table
  const o = (x: Outcome, d: any) => { const r = adviceForOutcome(x, COIN, ctx('en'), d); return [r.advice.code, r.sendAgain]; };
  assert.deepEqual(o('stored', { refused: true }), ['refused-landed', false]);
  assert.deepEqual(o('stored', { refused: true, aside: true }), ['refused-landed', false]);
  assert.deepEqual(o('dropped', { refused: true, aside: true }), ['refused-gone', false]);
  assert.deepEqual(o('dropped', { refused: true }), ['did-not-land', true], 'a refused entry still in its slot that cannot land: did-not-land');
  assert.deepEqual(o('pending', { refused: true, reason: 'refused-until-ttl' }), ['wallet-refused', true]);
  assert.deepEqual(o('pending', { refused: true, reason: 'refused-until-ttl', aside: true }), ['checking', false], 'aside: a later call went; wait for the refused one');
  assert.deepEqual(o('pending', { reason: 'resent' }), ['checking', false]);
  assert.deepEqual(o('conflict', { reason: 'double-landing' }), ['double-landing', false]);
  assert.deepEqual(o('undecidable', { reason: 'double-landing' }), ['double-landing', false]);
  const ent = { id: 'r1', circuitId: 'vote', scope: COIN, phase: 'submitted', refused: '2026-12-22T00:00:00.000Z' } as any;
  const wr = new WalletRefusedError(Object.assign(new Error('no'), { type: 'DAppConnectorAPIError', code: 'Rejected' }), ent, 'kept', undefined, '');
  assert.deepEqual([e(wr).status, e(wr).advice.code, e(wr).sendAgain], ['refused', 'wallet-refused', true], 'WalletRefusedError before wasNotSent');
  const rl = new RefusedCallLandedError(ent, { key: 'k.r.r1', entry: ent, outcome: 'stored', detail: 'landed', ms: 1, journal: 'removed' } as any);
  assert.deepEqual([e(rl).status, e(rl).advice.code, e(rl).sendAgain], ['already-done', 'refused-landed', false], 'RefusedCallLandedError before PendingCallError');
  const rlc = new RefusedCallLandedError(ent, { key: 'k.r.r1', entry: ent, outcome: 'conflict', reason: 'double-landing', detail: 'both', ms: 1, journal: 'kept' } as any);
  assert.deepEqual([e(rlc).status, e(rlc).advice.code, e(rlc).sendAgain], ['needs-person', 'double-landing', false]);
  const pdl = new PendingCallError({ id: 'p1', circuitId: 'vote', scope: COIN }, 'x', { key: 'k', outcome: 'conflict', reason: 'double-landing', detail: 'both', ms: 1, journal: 'kept' } as any);
  assert.deepEqual([e(pdl).advice.code, e(pdl).sendAgain], ['double-landing', false]);
  // ACCEPTANCE-RC3: a settle that threw (fault), and why nothing was sent
  assert.deepEqual(['VaultNetworkError', 'VaultConfigError', 'PrivateStateDecryptionError', 'VaultOfflineError', 'TypeError'].map((fault) => o('offline', { fault })[0]), ['store-other-network', 'app-config', 'device-secret-changed', 'offline', 'checking'] /* (I327: whatever threw, it was not the chain's silence) */);
  assert.deepEqual(o('pending', { fault: 'VaultNetworkError' }), ['checking', false], 'only for a settle that did not run to its end'); assert.deepEqual(o('offline', { reason: 'invariant' }), ['stopped', false]);
  const nse = (cause: unknown) => { const r = e(new NotSentError('x', { cause })); return [r.status, r.advice.code, r.sendAgain]; };
  assert.deepEqual(nse(new V.VaultOfflineError('get')), ['not-sent', 'network-down', true]); assert.deepEqual(nse(new V.VaultConfigError('x')), ['not-sent', 'app-config', false]); assert.deepEqual(nse(new V.VaultStateMissingError('k', false, null)), ['not-sent', 'state-missing', false]);
  assert.deepEqual(nse(new V.VaultRaceError('k', null, null)), ['not-sent', 'changed-elsewhere', true]); assert.deepEqual(nse(new Error('proof server said no')), ['not-sent', 'not-sent', true]);
  { const loop: any = new Error('a'); loop.cause = loop; assert.equal(codeOfCause(loop), undefined); for (const x of [null, undefined, 'fetch failed', 7]) assert.equal(codeOfCause(x), undefined); assert.equal(codeOfCause({ name: 'constructor' }), undefined); }
  ok(`table: ${OUT.length} outcomes x 2 languages -> one advice each (person's = show, waiting = auto), sendAgain only for dropped / not sent; ${ADVICE_CODES.length} codes have text`);
}

// ---- 7. docs/START.md and START.en.md: the first code block is at most 30 lines, the same in both, and all blocks type-check
// together (the second one is the app's saveFile, the third is for an app that deploys contracts); every advice code and every limit number is in both START-DETAILS
{
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const doc = (f: string) => readFileSync(path.join(root, 'docs', f), 'utf8');
  const blocks = (f: string) => { const m = [...doc(f).matchAll(/```ts\n([\s\S]*?)```/g)].map((x) => x[1]); assert.equal(m.length, 3, `${f}: the code, showCode to saveFile, and deploying`); return m; };
  const [ko, save, deploy] = blocks('START.md'), [en, saveEn, deployEn] = blocks('START.en.md');
  const lines = ko.trimEnd().split('\n').length;
  assert.ok(lines <= 30, `START.md code is ${lines} lines`);
  const code = (s: string) => s.split('\n').map((l) => l.replace(/\/\/.*$/, '').replace(/'[^'\n]*'/g, (x) => (/[가-힣]|[a-z]\.'$/.test(x) ? "'…'" : x)).replace(/`[^`]*`/g, (x) => (x.match(/\$\{[^}]*\}/g) ?? []).join(' ')).trimEnd()).join('\n');
  assert.equal(code(ko), code(en), 'START.md and START.en.md have the same code (comments and sentences aside)'); assert.equal(save, saveEn); assert.equal(code(deploy), code(deployEn));
  assert.ok(Math.max(...ko.split('\n').map((l) => l.replace(/\s*\/\/.*$/, '').length)) <= 150, 'no line is a paragraph');
  for (const [f, s] of [['START.md', ko], ['START.en.md', en]] as const) assert.match(doc(f), new RegExp(`\\(${lines}(줄| lines)\\)`), `${f} heading says ${lines}`);
  for (const f of ['START-DETAILS.md', 'START-DETAILS.en.md']) { const d = doc(f); for (const c of ADVICE_CODES) assert.ok(d.includes(`\`${c}\``), `${f} names ${c}`); }
  const limits = (f: string, h: RegExp) => { const d = doc(f); const from = d.search(h); assert.ok(from > 0); return [...d.slice(from).split('\n## ')[0].matchAll(/^(\d+)\. /gm)].map((m) => m[1]).join(); };
  assert.equal(limits('START-DETAILS.md', /^## 지키지 않는 것/m), limits('START-DETAILS.en.md', /^## What it does not protect/m));
  const from = (p: string) => JSON.stringify(path.join(root, p));
  const dir = mkdtempSync(path.join(tmpdir(), 'cg-start-doc-'));
  try {
    const file = path.join(dir, 'start-doc.ts');
    writeFileSync(file, [
      'declare const providers: any; declare const wallet: any; declare const INDEXER_GRAPHQL_URL: string; declare const contractAddress: string; declare const compiledContract: unknown;',
      'declare function show(s: string, seen?: () => unknown, done?: boolean): void; declare function refresh(): Promise<void>; declare function backupNotice(s?: string): void; declare const codeBox: HTMLElement; declare function freshPrivateState(): unknown; declare const sendButton: HTMLButtonElement; declare const cancelButton: HTMLButtonElement;',
      'declare const initialPrivateState: unknown; declare function keepAddress(a: string): void; let room: import(' + JSON.stringify(path.join(root, 'start', 'index.ts')) + ').Joined;',
      save, ko.replace("'@proof-kit/call-guard/start'", JSON.stringify(path.join(root, 'start', 'index.ts'))), deploy,
      'export { onCreateButton, room, vote, onBackupButton, onRestoreButton, onNewParticipantButton };',
    ].join('\n'));
    const client = (f: string) => /```ts\n([\s\S]*?)```/.exec(doc(f))![1]; assert.equal(code(client('BACKUP-STORE.md')), code(client('BACKUP-STORE.en.md')));
    writeFileSync(path.join(dir, 'backup-store.ts'), `declare const providers: any; declare const wallet: any; declare const INDEXER_GRAPHQL_URL: string; declare function onBackupNeeded(): void; declare function onBackup(): void;\n${client('BACKUP-STORE.md').replace("'@proof-kit/call-guard/start'", from('start/index.ts'))}\nexport { cg };`);
    writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', allowImportingTsExtensions: true, resolveJsonModule: true, noEmit: true, strict: true, skipLibCheck: true, lib: ['ES2022', 'DOM'], types: ['node'], typeRoots: [path.join(root, 'node_modules', '@types')] }, files: ['start-doc.ts', 'backup-store.ts'] }));
    const tsc = spawnSync(path.join(root, 'node_modules', '.bin', 'tsc'), ['-p', path.join(dir, 'tsconfig.json')], { encoding: 'utf8' });
    assert.equal(tsc.status, 0, `the START code or the backup store code does not type-check:\n${tsc.stdout}${tsc.stderr}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  ok(`docs: START code is ${lines} lines (≤ 30) with backup and restore, the same in ko and en, and type-checks against start/index.ts; START-DETAILS names all ${ADVICE_CODES.length} codes in both languages`);
}

console.log(`start unit: ${passed} ok`);
