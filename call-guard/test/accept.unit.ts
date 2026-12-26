// What the independent acceptance round of 2026-12-24 found (I50 default, I140-I143, V-I19, the address on a second deploy
// press), each scene as it was seen there.   node test/accept.unit.ts
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ts from 'typescript';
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
  return { journal, open: (hooks: Hooks = {}, onChange?: (rs: Recovery[]) => void, env: Partial<StartEnvironment> = {}) => startCallGuard({ backup: 'remind', providers: fakeProviders(io, hooks), name: 'unit-dapp', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'ko', ...(onChange ? { onChange } : {}) }, {
    journal, liveness: nodeLiveness(), locks, levelFactory: () => db, password: () => PW, chain: fakeChain(io), sdk: fakeSdk(io, hooks), find: fakeFind(), timing: { waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 }, ...env }) };
}

{ // ---- I141: an old request landed, a newer one never did: the newer news is the last thing said, and each says which press it is
  const io = memoryWorld(), d = device(io), hooks: Hooks = {}; edit(io, (w) => { w.landOnSubmit = false; });
  const s = await d.open(hooks), j = await s.joinAsNew(SPEC, FIRST), k = await s.joinAsNew({ ...SPEC, contractAddress: 'b2'.repeat(32) }, FIRST); assert.ok(j.ok && k.ok);
  assert.equal(no(await k.contract.callTx.vote('yes')).status, 'waiting'); const first = Object.keys(io.read().mempool)[0]; await new Promise((r) => setTimeout(r, 5));
  assert.equal(no(await j.contract.callTx.vote('no')).status, 'waiting'); s.stop();
  edit(io, (w) => { w.landed[first] = 1; w.mempool = {}; w.chainTime += 700_000; });
  const t = await d.open(); assert.deepEqual(t.recovered.map((r) => r.advice.code), ['saved', 'did-not-land']);
  assert.ok(t.recovered[0].pressedAt! < t.recovered[1].pressedAt!); for (const r of t.recovered) { assert.match(r.advice.text, / \(\d\d:\d\d:\d\d에 누른 요청\)$/); assert.notEqual(bare(r.advice.text), r.advice.text); }
  // the old success comes at every start until the person has seen it, and then never again
  // (I145) and so does "it did not land", or the old success would be the last word at the second opening
  t.stop(); const u = await d.open(); assert.deepEqual(u.recovered.map((r) => [r.advice.code, r.sendAgain]), [['saved', false], ['did-not-land', true]]); assert.equal(u.recovered[1].advice.text, t.recovered[1].advice.text); assert.equal((await u.recover()).length, 2); await u.recovered[0].acknowledge!(); u.stop();
  const v = await d.open(); assert.deepEqual(v.recovered.map((r) => r.advice.code), ['did-not-land']); await v.recovered[0].acknowledge!(); assert.deepEqual(await v.recover(), []); v.stop();
  const w = await d.open(); assert.deepEqual(w.recovered, []); w.stop();
  const a = { kind: 'show', code: 'saved', text: 'x' } as const, now = new Date(2026, 11, 24, 20, 0);
  assert.equal(aboutWhen(a, new Date(2026, 11, 24, 15, 12).toISOString(), 'ko', now).text, 'x (15:12:00에 누른 요청)'); assert.equal(aboutWhen(a, new Date(2026, 11, 23, 9, 5).toISOString(), 'ko', now).text, 'x (12월 23일 09:05:00에 누른 요청)');
  assert.equal(aboutWhen(a, new Date(2026, 11, 23, 9, 5).toISOString(), 'en', now).text, 'x (the request of Dec 23, 09:05:00)'); assert.equal(aboutWhen(a, undefined, 'en', now), a);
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
    return { vault, guard, journal, backup: (more: object = {}) => exportBackup({ password: SECRET, vault: fromVault(vault), journal, includeSigningKeys: true, ...at, ...more } as any), restore: (file: string) => importBackup(file, { password: SECRET, vault: fromVault(vault), guard, ...at } as any) };
  };
  const a = await machine(db); assert.deepEqual((await a.vault.list()).entries.map((e) => [e.contractAddress, e.privateStateId]), [[ADDR, PSID]]); assert.deepEqual(warned, []);
  const f = await a.backup(); assert.deepEqual([f.held.length, f.skipped], [2, []]); assert.deepEqual(await raw.get(PSID), { ...FIRST, votes: 3 }, 'the value itself is not touched');
  const b = await machine(new MemoryLevel<string, string>()); await assert.rejects(b.backup(), (e: any) => e instanceof BackupIncompleteError && e.code === 'CALL_GUARD_BACKUP_INCOMPLETE' && e.skipped.length === 0);
  const empty = await b.backup({ partial: true }); assert.equal((await b.restore(empty.file)).applied, 'none', 'nothing in it: nothing was applied');
  assert.equal((await b.restore(f.file)).applied, 'all'); assert.deepEqual(await b.vault.forContract(ADDR).get(PSID), { ...FIRST, votes: 3 }); assert.deepEqual(await b.vault.getSigningKey(ADDR as any), key);
  // I151: a call the wallet refused is still watched: it travels with its state
  hooks.refuse = 'before'; await assert.rejects(a.guard.callTx({ compiledContract: {}, contractAddress: ADDR, circuitId: 'vote', privateStateId: PSID, args: ['yes'] } as any));
  const c = await machine(new MemoryLevel<string, string>()), [mine] = (await a.journal.list()).entries; assert.ok(mine.refused); assert.equal((await c.restore((await a.backup()).file)).applied, 'all'); assert.deepEqual((await c.journal.list()).entries.map((e) => [e.id, e.refused]), [[mine.id, mine.refused]]);
  // one that is being made this moment cannot: no file is made that keeps quiet about it
  const { refused: _r, txIds: _t, ttl: _l, ...making } = mine as any; await a.journal.remove(mine.key, mine.id); await a.journal.create({ ...making, phase: 'built' });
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
{ // ---- I145: a later request there that came through ends it too, and one on another contract does not
  const io = memoryWorld(), d = device(io); edit(io, (w) => { w.landOnSubmit = false; }); const s = await d.open(), j = await s.joinAsNew(SPEC, FIRST), k = await s.joinAsNew({ ...SPEC, contractAddress: 'b2'.repeat(32) }, FIRST); assert.ok(j.ok && k.ok);
  no(await j.contract.callTx.vote('yes')); s.stop(); edit(io, (w) => { w.mempool = {}; w.chainTime += 700_000; w.landOnSubmit = true; });
  const t = await d.open(), codes = async () => (await t.recover()).map((r) => r.advice.code), a = await t.join(SPEC), b = await t.join({ ...SPEC, contractAddress: 'b2'.repeat(32) }); assert.ok(a.ok && b.ok); assert.deepEqual(await codes(), ['did-not-land']);
  assert.ok((await b.contract.callTx.vote('no')).ok); assert.deepEqual(await codes(), ['did-not-land']); assert.ok((await a.contract.callTx.vote('no')).ok); assert.deepEqual(await codes(), []); t.stop();
  ok('I145: "it did not land" is told until acknowledged or until a later request on that private state came through');
}
for (const old of [false, true]) { // ---- I144: a backup made while a request was under way; on the restored device another request goes, the same one is held
  const io = memoryWorld(), a = device(io), b = device(io), got: Recovery[] = []; edit(io, (w) => { w.landOnSubmit = false; });
  const s = await a.open(), j = await s.joinAsNew(SPEC, FIRST); assert.ok(j.ok); no(await j.contract.callTx.vote('yes')); const made = (await a.journal.list()).entries[0];
  if (old) { const { req: _, ...rest } = made; await a.journal.put(rest as any); } // as a file of 0.1.1-rc3 or earlier has it
  const f = await s.makeBackup(); assert.ok(f.ok); s.stop(); await new Promise((r) => setTimeout(r, 1_100));
  const t = await b.open({}, (rs) => { got.push(...rs); }); const r = await t.restoreBackup(f.file, f.code); assert.ok(r.ok, JSON.stringify(r.advice));
  assert.equal(got.at(-1)?.advice.kind, 'auto', 'the button waits as soon as the restore is over');
  const e = (await b.journal.list()).entries[0]; assert.deepEqual([e.id, e.req, e.createdAt], [made.id, old ? undefined : made.req, made.createdAt], 'the request it was, made when it was made');
  const k = await t.join(SPEC); assert.ok(k.ok); block(io); edit(io, (w) => { w.landOnSubmit = true; });
  const [row] = await t.recover(); assert.deepEqual([row.advice.code, row.pressedAt], ['saved', made.createdAt]);
  const other = await k.contract.callTx.vote('no');
  if (old) { const x = no(other); assert.equal(x.advice.code, 'saved'); assert.match(x.advice.text, /같은 요청인지 알 수 없어서/); assert.ok((await k.contract.callTx.vote('no')).ok, 'held once'); }
  else { assert.ok(other.ok, 'another request goes at once'); const x = no(await k.contract.callTx.vote('yes')); assert.equal(x.status, 'already-done'); assert.doesNotMatch(x.advice.text, /알 수 없어서/); }
  assert.equal(Object.keys(io.read().landed).length, 2); t.stop();
  ok(`I144: a request that came with ${old ? 'an old file (which request it was is not known) holds that circuit once, and says that it cannot tell' : 'the file holds only itself on the restored device, with the time it was pressed'}`);
}
for (const how of ['over', 'landed'] as const) { // ---- I146: the request in the file was over before the restore: the page that restores says so
  const io = memoryWorld(), a = device(io), b = device(io), got: Recovery[] = []; edit(io, (w) => { w.landOnSubmit = false; });
  const s = await a.open(), j = await s.joinAsNew(SPEC, FIRST); assert.ok(j.ok); no(await j.contract.callTx.vote('yes')); const made = (await a.journal.list()).entries[0];
  const f = await s.makeBackup(); assert.ok(f.ok); s.stop(); if (how === 'landed') block(io); else edit(io, (w) => { w.mempool = {}; w.chainTime += 700_000; });
  const t = await b.open({}, (rs) => { got.push(...rs); }), r = await t.restoreBackup(f.file, f.code); assert.ok(r.ok, JSON.stringify(r.advice)); const code = how === 'landed' ? 'saved' : 'did-not-land';
  assert.deepEqual(got.map((x) => [x.advice.code, x.pressedAt, typeof x.acknowledge]), [[code, made.createdAt, 'function']]); t.stop();
  const u = await b.open(); assert.deepEqual(u.recovered.map((x) => x.advice.code), [code], 'until acknowledged'); await u.recovered[0].acknowledge!(); u.stop(); const v = await b.open(); assert.deepEqual(v.recovered, []); v.stop();
  ok(`I146: restored after the request of the file ${how === 'landed' ? 'had landed' : 'could not land any more'}: said on that page, and again until acknowledged`);
}
{ // ---- I144: what is left out is named: one damaged value does not keep the rest from a file, a request made without scope says how to end it
  const io = memoryWorld(), chain = fakeChain(io), db = new MemoryLevel<string, string>(), SECRET = 'File-Pass-word!7Q', other = 'c3'.repeat(32), key = (x: string) => ({ tag: 'schnorr', value: x.repeat(32) });
  const open = (level: MemoryLevel<string, string>) => createVault({ name: 'node-app', accountId: COIN, password: () => PW, networkId: 'undeployed', chain, locks: memoryLocks(), levelFactory: () => level as any, signingKeys: 'include' });
  const vault = await open(db), journal = new MemoryJournalStore(), at = { networkId: 'undeployed', anchor: { read: async () => ({ ...await chain.anchor(), genesis: await chain.genesis() }) } };
  await vault.forContract(ADDR).set(PSID, FIRST); await vault.setSigningKey(ADDR as any, key('fe') as any); await vault.setSigningKey(other as any, key('fd') as any);
  const port = fromVault(vault), damaged = { ...port, read: async (slot: any) => { if (slot.key === `signing-key:${other}`) throw Object.assign(new Error('bad'), { name: 'PrivateStateDecryptionError' }); return port.read(slot); } };
  const make = (more: object = {}) => exportBackup({ password: SECRET, vault: damaged, journal, includeSigningKeys: true, ...at, ...more } as any);
  await assert.rejects(make(), (e: any) => e instanceof BackupIncompleteError && /cannot be decrypted/.test(e.message) && !/reconcile/.test(e.message));
  const f = await make({ partial: true }); assert.deepEqual([f.held.length, f.skipped], [2, [{ key: `signing-key:${other}`, reason: 'unreadable' }]]);
  // the same with a store whose bytes are really damaged, not a stand-in for it
  const cut = new MemoryLevel<string, string>(), whole = await open(cut); await whole.forContract(ADDR).set(PSID, FIRST); await whole.setSigningKey(ADDR as any, key('fe') as any); await whole.setSigningKey(other as any, key('fd') as any); let hurt = 0;
  if (cut.status !== 'open') await cut.open(); for await (const [k, x] of cut.iterator()) if (k.includes('sign') && k.endsWith(other) && !k.includes('cg~')) { hurt++; await cut.put(k, `${x.slice(0, -8)}AAAAAAAA`); } assert.equal(hurt, 1, 'the one stored key was found');
  const g = await exportBackup({ password: SECRET, vault: fromVault(await open(cut)), journal, includeSigningKeys: true, partial: true, ...at } as any); assert.deepEqual([g.held.length, g.skipped], [2, [{ key: `signing-key:${other}`, reason: 'unreadable' }]]);
  const v2 = await open(new MemoryLevel<string, string>()), guard = (v: typeof vault, o: object) => createCallGuard({ ...fakeProviders(io), privateStateProvider: v } as any, { journal: 'j' in o ? journal : new MemoryJournalStore(), liveness: nodeLiveness(), locks: memoryLocks(), chain, sdk: fakeSdk(io) as any, waitMs: 30, pollMs: 2, ...o } as any);
  const back = await importBackup(f.file, { password: SECRET, vault: fromVault(v2), guard: guard(v2, { scope: v2.scope }), ...at } as any); assert.deepEqual([back.applied, back.missing], ['all', 1], 'the restore knows that the file was not everything');
  edit(io, (w) => { w.landOnSubmit = false; }); await assert.rejects(guard(vault, { j: 1 }).callTx({ compiledContract: {}, contractAddress: ADDR, circuitId: 'vote', privateStateId: PSID, args: ['yes'] } as any));
  await assert.rejects(make(), (e: any) => e instanceof BackupIncompleteError && e.skipped.some((x: any) => x.reason === 'no-scope') && /without `scope`/.test(e.message));
  ok('I144: what a backup leaves out is named by its reason, a damaged value leaves out only itself, and the restore says how many are missing');
}
{ // ---- a refused deployment, pressed again: while that press runs, the old refusal does not come back over "deploying ..."
  const io = memoryWorld(), d = new Device(io), hooks: Hooks = {}, got: Recovery[] = []; edit(io, (w) => { w.landOnSubmit = false; });
  hooks.refuse = 'before'; const s = await d.open(hooks, { timing: { waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 20, refusedSettleMs: 50 }, opts: { onChange: (rs: Recovery[]) => { got.push(...rs); } } } as any); assert.equal((await s.deploy(DEPLOY as any)).ok, false); got.length = 0;
  hooks.refuse = undefined; edit(io, (w) => { w.landOnSubmit = true; }); let answer!: () => void; hooks.prove = new Promise<void>((r) => { answer = r; });
  const p = s.deploy(DEPLOY as any); for (let i = 0; i < 5; i++) { await new Promise((r) => setTimeout(r, 20)); await s.recover(); } assert.deepEqual(got.filter((x) => x.advice.code === 'wallet-refused'), []); answer(); assert.ok((await p).ok); s.stop();
  ok('I145: the refusal of an earlier deployment is not told while the next press of it runs');
}
for (const f of ['TOOLS.md', 'TOOLS.en.md']) { // ---- the Node backup code of the docs, run as it stands. findDeployedContract does what the official one does to the key
  const text = /```ts\n(import \{ readFile[\s\S]*?)```/.exec(readFileSync(new URL(`../docs/${f}`, import.meta.url), 'utf8'))![1], dir = mkdtempSync(path.join(tmpdir(), 'cg-node-doc-'));
  const body = ts.transpileModule(text.replace(/^import .*$/gm, ''), { compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext } }).outputText, io = memoryWorld(), chain = fakeChain(io), at = (p: string) => path.join(dir, path.basename(p));
  const real = { tag: 'schnorr', value: 'fe'.repeat(32) }; let made = 0, die: '' | 'marked' | 'half' = '', stuck = () => {};
  const machine = async (level: MemoryLevel<string, string>, mark: string) => {
    const said: string[] = [], file = (p: string) => (p.startsWith('./') ? `${at(p)}-${mark}` : p);
    const deps = { readFile: (p: string, e: any) => readFile(file(p), e), writeFile: (p: string, x: string) => writeFile(file(p), x), rename: async (p: string, to: string) => { await rename(file(p), file(to)); if (die === 'marked') throw new Error('cut'); }, rm: (p: string, o: any) => rm(file(p), o),
      Level: class { constructor() { return level; } }, createVault: (o: any) => createVault({ ...o, indexerUri: undefined, chain }), memoryLocks, FileJournalStore: class { constructor() { return new MemoryJournalStore(); } },
      createCallGuard: (p: any, o: any) => createCallGuard(p, { ...o, indexerUri: undefined, chain, liveness: nodeLiveness(), sdk: fakeSdk(io) as any, waitMs: 30, pollMs: 2 }), BackupIncompleteError,
      fromVault: (v: any) => { const s = fromVault(v); return { ...s, get vaultId() { return s.vaultId; }, get scope() { return s.scope; }, importRecord: (slot: any, ...r: any[]) => { if (die === 'half' && slot.kind !== 'state') { stuck(); return new Promise(() => {}); } return (s.importRecord as any)(slot, ...r); } }; }, // 'half': the process ends between the state and the key
      exportBackup: (o: any) => exportBackup({ ...o, indexerUri: undefined, anchor }), importBackup: (t: string, o: any, c: any) => importBackup(t, { ...o, indexerUri: undefined, anchor }, c),
      findDeployedContract: async (p: any, o: any) => { if (!await p.privateStateProvider.getSigningKey(o.contractAddress)) { made++; await p.privateStateProvider.setSigningKey(o.contractAddress, { tag: 'schnorr', value: 'aa'.repeat(32) }); } return { ok: true }; },
      providers: fakeProviders(io), networkId: 'undeployed', indexerUri: 'x', storeFolder: dir, storePassword: PW, compiledContract: {}, say: (s: string) => { said.push(s); } };
    const run = new (Object.getPrototypeOf(async () => {}).constructor)(...Object.keys(deps), `${body}\nreturn { join, backup, restore, vault };`); return { ...await run(...Object.values(deps)), said };
  };
  const anchor = { read: async () => ({ ...await chain.anchor(), genesis: await chain.genesis() }) }, file = path.join(dir, 'a.cgbackup'), CODE = 'File-Pass-word!7Q';
  try {
    const a = await machine(new MemoryLevel<string, string>(), 'a'); await a.vault.create(ADDR, PSID, { ...FIRST, votes: 3 }); await a.vault.setSigningKey(ADDR, real); await a.backup(file, CODE); assert.deepEqual(a.said, []);
    // the device was lost and the person presses first: nothing is made, and the restore brings the real key back
    const disk = new MemoryLevel<string, string>(), b = await machine(disk, 'b'); assert.equal(await b.join(ADDR, PSID), null); assert.equal(b.said.length, 1); assert.equal(made, 0); assert.deepEqual(await b.vault.listSigningKeys(), []);
    die = 'marked'; await assert.rejects(b.restore(file, CODE)); await new Promise<void>((r) => { stuck = r; die = 'half'; void b.restore(file, CODE); }); die = ''; const c = await machine(disk, 'b'); assert.equal(c.said.length, 1, 'a restore that was cut off is told at the next start');
    // half restored (the state, not the key): a press joins nothing, and a wrong password, another file and a broken one do not take the notice away
    assert.ok(await c.vault.forContract(ADDR).get(PSID)); assert.equal(await c.vault.getSigningKey(ADDR), null); assert.equal(await c.join(ADDR, PSID), null); assert.equal(made, 0);
    const old = path.join(dir, 'old.cgbackup'), broken = path.join(dir, 'broken.cgbackup'); await a.backup(old, CODE); await writeFile(broken, readFileSync(file, 'utf8').slice(0, 200));
    await c.restore(file, 'Wrong-Pass-word!7Q'); assert.ok(!c.said.some((s) => s.includes('undefined'))); for (const f of [old, broken]) await c.restore(f, CODE);
    const again = await machine(disk, 'b'); assert.equal(again.said.length, 1, 'still told'); assert.equal(await again.join(ADDR, PSID), null);
    c.said.length = 0; await c.restore('./restore-unfinished', CODE); assert.match(c.said[0], /^1/); assert.equal(c.said.length, 1); assert.deepEqual(await c.vault.getSigningKey(ADDR), real); assert.ok(await c.join(ADDR, PSID)); assert.equal(made, 0);
    c.said.length = 0; await c.restore(file, CODE); assert.match(c.said[0], /^0/, 'nothing written, and it says so'); assert.deepEqual((await machine(disk, 'b')).said, []);
    // a key that is another one here is named, not passed over
    const d = await machine(new MemoryLevel<string, string>(), 'd'); await d.vault.setSigningKey(ADDR, { tag: 'schnorr', value: 'aa'.repeat(32) }); await d.restore(file, CODE); assert.equal(d.said.length, 2); assert.match(d.said[1], /signing-key:.*diverged/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  ok(`${f}: the Node backup code, run: no new key on a device without the state, the real one comes back, and what was not written or not finished is said`);
}
console.log(`accept unit: ${passed} ok`);
