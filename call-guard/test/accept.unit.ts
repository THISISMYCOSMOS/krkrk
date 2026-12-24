// What the independent acceptance round of 2026-12-24 found (I50 default, I140-I143, V-I19, the address on a second deploy
// press), each scene as it was seen there.   node test/accept.unit.ts
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { MemoryLevel } from 'memory-level';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { aboutWhen } from '../start/advice.ts';
import { startCallGuard, type CallOutcome, type Recovery, type StartEnvironment } from '../start/index.ts';
import { BackupIncompleteError, exportBackup, fromVault, importBackup } from '../portable/index.ts';
import { createCallGuard, MemoryJournalStore, PendingCallError } from '../src/browser.ts';
import { nodeLiveness } from '../src/index.ts';
import { createVault, memoryLocks } from '../vault/index.ts';
import { ADDR, COIN, PSID, PW, bare, edit, fakeChain, fakeFind, fakeProviders, fakeSdk, memoryWorld, type Hooks, type WorldIo } from './start.fixture.ts';
import { Device, SPEC as DEPLOY, block, sdkOf, sent } from './deploy.fixture.ts';

let passed = 0; const ok = (msg: string) => { passed++; console.log(`ok ${msg}`); };
const SPEC = { contractAddress: ADDR, privateStateId: PSID, compiledContract: { name: 'Voting' } }, FIRST = { votes: 0, secret: 's' };
const until = async (what: string, f: () => boolean) => { for (let i = 0; !f(); i++) { assert.ok(i < 1_500, `never came: ${what}`); await new Promise((r) => setTimeout(r, 2)); } };
const no = (r: CallOutcome) => { assert.equal(r.ok, false); return r as Extract<CallOutcome, { ok: false }>; };
function device(io: WorldIo) {
  const db = new MemoryLevel<string, string>(), journal = new MemoryJournalStore(), locks = memoryLocks();
  return { journal, open: (hooks: Hooks = {}, onChange?: (rs: Recovery[]) => void, env: Partial<StartEnvironment> = {}) => startCallGuard({ providers: fakeProviders(io, hooks), name: 'unit-dapp', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'ko', ...(onChange ? { onChange } : {}) }, {
    journal, liveness: nodeLiveness(), locks, levelFactory: () => db, password: () => PW, chain: fakeChain(io), sdk: fakeSdk(io, hooks), find: fakeFind(), timing: { waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 }, ...env }) };
}

{ // ---- I141: an old request landed, a newer one never did: the newer news is the last thing said, and each says which press it is
  const io = memoryWorld(), d = device(io), hooks: Hooks = {}; edit(io, (w) => { w.landOnSubmit = false; });
  const s = await d.open(hooks), j = await s.joinAsNew(SPEC, FIRST), k = await s.joinAsNew({ ...SPEC, contractAddress: 'b2'.repeat(32) }, FIRST); assert.ok(j.ok && k.ok);
  assert.equal(no(await k.contract.callTx.vote('yes')).status, 'waiting'); const first = Object.keys(io.read().mempool)[0]; await new Promise((r) => setTimeout(r, 5));
  assert.equal(no(await j.contract.callTx.vote('no')).status, 'waiting'); s.stop();
  edit(io, (w) => { w.landed[first] = 1; w.mempool = {}; w.chainTime += 700_000; });
  const t = await d.open(); assert.deepEqual(t.recovered.map((r) => r.advice.code), ['saved', 'did-not-land']);
  assert.ok(t.recovered[0].pressedAt! < t.recovered[1].pressedAt!); for (const r of t.recovered) { assert.match(r.advice.text, / \(\d\d:\d\d에 누른 요청\)$/); assert.notEqual(bare(r.advice.text), r.advice.text); }
  // the old success comes at every start until the person has seen it, and then never again
  t.stop(); const u = await d.open(); assert.deepEqual(u.recovered.map((r) => r.advice.code), ['saved']); const seen = u.recovered[0].acknowledge!; await seen(); u.stop();
  const v = await d.open(); assert.deepEqual(v.recovered, []); v.stop();
  const a = { kind: 'show', code: 'saved', text: 'x' } as const, now = new Date(2026, 11, 24, 20, 0);
  assert.equal(aboutWhen(a, new Date(2026, 11, 24, 15, 12).toISOString(), 'ko', now).text, 'x (15:12에 누른 요청)'); assert.equal(aboutWhen(a, new Date(2026, 11, 23, 9, 5).toISOString(), 'ko', now).text, 'x (12월 23일 09:05에 누른 요청)');
  assert.equal(aboutWhen(a, new Date(2026, 11, 23, 9, 5).toISOString(), 'en', now).text, 'x (the request of Dec 23, 09:05)'); assert.equal(aboutWhen(a, undefined, 'en', now), a);
  ok('I141: the newest news is last, each sentence has the time of its press; a success is told again until "seen", then not any more');
}
{ // ---- I141: pressed in a second tab while the first is at it: when that is over, this tab hears that it may press
  const io = memoryWorld(), d = device(io); let answer!: () => void; const hold: Hooks = { prove: new Promise<void>((r) => { answer = r; }) }, got: Recovery[] = [];
  const s = await d.open(hold), j = await s.joinAsNew(SPEC, FIRST); assert.ok(j.ok); const t = await d.open({}, (rs) => { got.push(...rs); }), k = await t.join(SPEC); assert.ok(k.ok);
  const p = j.contract.callTx.vote('yes'); await new Promise((r) => setTimeout(r, 20)); const r = no(await k.contract.callTx.vote('no')); assert.deepEqual([r.advice.code, r.advice.kind, r.sendAgain], ['previous-call-open', 'auto', false]);
  await new Promise((x) => setTimeout(x, 60)); assert.deepEqual(got.filter((x) => x.advice.kind === 'show'), [], 'not before it is over'); answer(); assert.ok((await p).ok);
  await until('previous-done', () => got.some((x) => x.advice.code === 'previous-done')); const [row] = got.filter((x) => x.advice.code === 'previous-done'); assert.deepEqual([row.advice.kind, row.sendAgain], ['show', true]); assert.ok(!got.slice(got.indexOf(row)).some((x) => x.advice.kind === 'auto'), 'the button is on again');
  assert.ok((await k.contract.callTx.vote('no')).ok); assert.equal(Object.keys(io.read().landed).length, 2); s.stop(); t.stop();
  ok('I141: a press turned away for another tab\'s request hears once that it is over, and the next press goes');
}
{ // ---- I142: the circuit's assert, as midnight-js hands it on
  const io = memoryWorld(), d = device(io), hooks: Hooks = {}, s = await d.open(hooks), j = await s.joinAsNew(SPEC, FIRST); assert.ok(j.ok);
  for (const e of [new Error('failed assert: already voted'), new Error('Unexpected error', { cause: new Error('Error: failed assert: insufficient balance') })]) {
    hooks.buildThrows = e; const r = no(await j.contract.callTx.vote('yes')); assert.deepEqual([r.status, r.advice.code, r.advice.kind, r.sendAgain], ['not-sent', 'contract-refused', 'show', false]);
  }
  assert.equal((await s.guard.pending()).entries.length, 0); hooks.buildThrows = undefined; assert.ok((await j.contract.callTx.vote('no')).ok, 'something else goes'); s.stop();
  ok('I142: a failed assert is contract-refused, never "press again", whatever its words; nothing was sent or kept');
}
{ // ---- I50: createCallGuard with nothing said about it: closed after the hand-over, opened, the same call again
  const io = memoryWorld(), journal = new MemoryJournalStore(); let state: any = FIRST; const store = { forContract: () => store, get: async () => state, set: async (_: string, v: unknown) => { state = v; } };
  const guard = (o: object = {}) => createCallGuard({ ...fakeProviders(io), privateStateProvider: store } as any, { journal, liveness: nodeLiveness(), locks: memoryLocks(), chain: fakeChain(io), sdk: fakeSdk(io) as any, waitMs: 30, pollMs: 2, ...o } as any);
  const call = { compiledContract: {}, contractAddress: ADDR, circuitId: 'vote', privateStateId: PSID, args: ['yes'] } as any;
  for (const [o, landed] of [[{}, 1], [{ holdUntold: false }, 2]] as const) {
    edit(io, (w) => { w.landed = {}; w.landOnSubmit = false; }); await assert.rejects(guard(o).callTx(call)); block(io); edit(io, (w) => { w.landOnSubmit = true; });
    const g = guard(o), [row] = await g.reconcile(); assert.equal(row.outcome, 'stored');
    if (landed === 1) { await assert.rejects(g.callTx(call), (e: any) => e instanceof PendingCallError && e.settled?.reason === 'landed-untold' && e.settled.sameRequest === true); } else await g.callTx(call);
    assert.equal(Object.keys(io.read().landed).length, landed);
    if (landed === 1) { await g.callTx(call); assert.equal(Object.keys(io.read().landed).length, 2, 'once more: that is a wish'); }
  }
  ok('I50: createCallGuard holds it by default, also after reconcile(); holdUntold: false sends it');
}
{ // ---- V-I19, I140: a vault put over a store the app already used; the first backup has everything
  const db = new MemoryLevel<string, string>(), level = levelPrivateStateProvider({ levelFactory: () => db as any, midnightDbName: 'node-app', accountId: COIN, privateStoragePasswordProvider: () => PW } as any) as any, raw = level.forContract(ADDR), hooks: Hooks = {};
  const key = { tag: 'schnorr', value: 'fe'.repeat(32) }, SECRET = 'File-Pass-word!7Q';
  await raw.set(PSID, { ...FIRST, votes: 3 }); await level.setSigningKey(ADDR, key);
  const io = memoryWorld(), chain = fakeChain(io), warned: unknown[] = [];
  const machine = async (level: MemoryLevel<string, string>) => {
    const vault = await createVault({ name: 'node-app', accountId: COIN, password: () => PW, networkId: 'undeployed', chain, locks: memoryLocks(), levelFactory: () => level as any, signingKeys: 'include', onEvent: (e: any) => { warned.push(e); } });
    const journal = new MemoryJournalStore(), guard = createCallGuard({ ...fakeProviders(io, hooks), privateStateProvider: vault } as any, { journal, liveness: nodeLiveness(), chain, sdk: fakeSdk(io) as any, scope: vault.scope, waitMs: 30, pollMs: 2 } as any);
    const at = { networkId: 'undeployed', anchor: { read: async () => { const a = await chain.anchor(); return { ...a, genesis: await chain.genesis() }; } } };
    return { vault, guard, backup: (more: object = {}) => exportBackup({ password: SECRET, vault: fromVault(vault), journal, includeSigningKeys: true, ...at, ...more } as any), restore: (file: string) => importBackup(file, { password: SECRET, vault: fromVault(vault), guard, ...at } as any) };
  };
  const a = await machine(db); assert.deepEqual((await a.vault.list()).entries.map((e) => [e.contractAddress, e.privateStateId]), [[ADDR, PSID]]); assert.deepEqual(warned, []);
  const f = await a.backup(); assert.deepEqual([f.held.length, f.skipped], [2, []]); assert.deepEqual(await raw.get(PSID), { ...FIRST, votes: 3 }, 'the value itself is not touched');
  const b = await machine(new MemoryLevel<string, string>()); await assert.rejects(b.backup(), (e: any) => e instanceof BackupIncompleteError && e.code === 'CALL_GUARD_BACKUP_INCOMPLETE' && e.skipped.length === 0);
  const empty = await b.backup({ partial: true }); assert.equal((await b.restore(empty.file)).applied, 'none', 'nothing in it: nothing was applied');
  assert.equal((await b.restore(f.file)).applied, 'all'); assert.deepEqual(await b.vault.forContract(ADDR).get(PSID), { ...FIRST, votes: 3 }); assert.deepEqual(await b.vault.getSigningKey(ADDR as any), key);
  // a call the wallet refused is still open: that state cannot travel, and no file is made that keeps quiet about it
  hooks.refuse = 'before'; await assert.rejects(a.guard.callTx({ compiledContract: {}, contractAddress: ADDR, circuitId: 'vote', privateStateId: PSID, args: ['yes'] } as any));
  await assert.rejects(a.backup(), (e: any) => e instanceof BackupIncompleteError && e.skipped.length === 1 && e.skipped[0].reason === 'busy'); assert.deepEqual((await a.backup({ partial: true })).held.length, 1, 'the signing key alone, and the app was told');
  ok('V-I19 / I140: a store used before the vault is in the first backup, with the signing key; an empty file or one without everything is refused, and an empty one made all the same restores as "none"');
}
{ // ---- I63: the second press gives the address, with the errors as midnight-js 6.0.0 wraps them (a plain Error as cause)
  const io = memoryWorld(); edit(io, (w) => { w.landOnSubmit = false; }); const d = new Device(io), hooks: Hooks = {}, real = sdkOf(io, hooks);
  const sdk = { ...real, submitTxAsync: async (p: any, o: any) => { try { return await real.submitTxAsync(p, o); } catch (e: any) { throw Object.assign(new Error('Provider submitTx failed', { cause: Object.assign(new Error(`${e?.name}: ${e?.message}`), e?.code === undefined ? {} : { code: e.code }) }), { name: 'ProviderFailedError' }); } } };
  const more = { sdk, timing: { waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 400 } }; hooks.refuse = 'after-relay';
  const s = await d.open(hooks, more as any); assert.equal((await s.deploy(DEPLOY as any)).ok, false); hooks.refuse = undefined; setTimeout(() => block(io), 150);
  const r = await s.deploy(DEPLOY as any); assert.equal(r.ok, false); assert.deepEqual([(r as any).status, (r as any).advice.code, r.contractAddress], ['already-done', 'deployed', d.made[0].address]); assert.equal(sent(io).length, 1); s.stop();
  ok('I63: a deployment found landed right before the next one would go: its address is in the answer although midnight-js wraps the error');
}
console.log(`accept unit: ${passed} ok`);
