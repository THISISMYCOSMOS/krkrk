// Where two rules meet that were made apart: what an app gives with a request or a join (I230-I235: requestId, patchState, version and migrate, providers of its own, one account
// in two spellings) and the ways on for a person (I240-I249: setAside(), "OK" on a request this device cannot finish, a backup taken in place of what is here, a request that waits for
// its envelope, the keys of a contract after a refusal).    node test/crossed.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { NOTE, SAY, adviceForFailure, textOf } from '../start/advice.ts';
import type { JoinResult } from '../start/index.ts';
import { Browser, NEW, forget, other, press as refusedStart, used as usedStart } from './aside.fixture.ts';
import { PLAIN, PayDevice, SPEC, World, block, codeOf, edit, rawVault, sentence, statuses, until, upgraded, wait, type Page } from './situations.fixture.ts';
import { SPEC as VOTING, fresh, state as stateOf } from './backup-first.fixture.ts';
import { bech32m } from './spelling.fixture.ts';
import { COIN, GENESIS, fakeProviders, memoryWorld } from './start.fixture.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const A = SPEC.contractAddress, ID = SPEC.privateStateId!, N = (s: any): number => s?.n ?? 0;
/** The app's versions, as in test/version.unit.ts: 0 gave no number; each later one writes its own into the state, and its circuit takes no other. */
const migrate = (to: number) => (s: any, from: number) => { assert.equal(N(s), from, `migrate() was given a state of ${N(s)} and told ${from}`); return { ...s, n: to, [`v${to}`]: `from ${from}` }; };
const works = (p: Page, v: number) => { p.f.nextState = (cur: any) => { assert.equal(N(cur), v, `the code of version ${v} was given a state of ${N(cur)}`); return { ...cur, votes: cur.votes + 1 }; }; return p; };
const join = async (p: Page, v: number): Promise<JoinResult> => { works(p, v); const j = await p.s.join(SPEC, (v ? { version: v, migrate: migrate(v) } : {}) as any); if (j.ok) p.c = j.contract; return j; };
const okay = async (p: Page, v: number) => { const j = await join(p, v); assert.ok(j.ok, `${(j as any).advice?.code} ${(j as any).error} ${(j as any).error?.cause}`); };
const stored = async (p: Page): Promise<any> => rawVault(p.s.vault).forContract(A).get(ID), fits = async (p: Page) => { const s = await stored(p); assert.equal((await rawVault(p.s.vault).meta(A, ID))?.shape ?? 0, N(s), 'the number is not the one of the stored state'); return s; };
const press = async (p: Page, x: unknown = 1n): Promise<any> => p.c!.callTx.reveal(x), leave = (p: Page) => { p.s.stop(); p.closed = true; };
async function used(v = 0, votes = 1, w = new World(), o: Parameters<World['page']>[1] = {}) {
  const p = works(await w.page(undefined, o), v); w.code = await w.p.ready(p.s); const j = await p.s.joinAsNew(SPEC, { votes: 0, secret: 's', ...(v ? { n: v } : {}) }, v ? { version: v } : {}); assert.ok(j.ok); p.c = j.contract;
  for (let i = 0; i < votes; i++) assert.ok((await press(p, BigInt(100 + i))).ok); await fits(p); return { w, p };
}
/** A request that landed while the app changed the data here. */
const changed = async (w: World, p: Page) => { w.later(); const r = await press(p, 7n); assert.ok(!r.ok); await p.s.vault.update(A, ID, (x: any) => ({ ...x, note: 'mine' })); block(w.io); w.later(false); const row = (await p.s.recover()).find((x) => x.advice.code === 'landed-but-changed'); assert.ok(row?.acknowledge); return row; };
const refuses = async (p: Page) => { const was = p.f.nextState; p.f.nextState = () => { throw new Error('failed assert: this note is not known'); }; const r = await press(p, 9n); p.f.nextState = was; assert.equal(r.advice.code, 'contract-refused', codeOf(r)); return r; };

test('version x "OK": what was put aside keeps its number, and is brought to the version of the page before anything is made of it', async () => {
  const { w, p } = await used(0), row = await changed(w, p); await row.acknowledge!(); assert.deepEqual(await fits(p), { votes: 1, secret: 's', note: 'mine' }); leave(p);
  const q = await w.page(p.d); await okay(q, 2); assert.equal((await fits(q)).note, 'mine'); const r = await refuses(q); assert.ok(r.advice.text.includes(NOTE.closedData.en)); await r.acknowledge(); assert.equal((await stored(q)).votes, 2, 'what the request had made'); await fits(q);
  const n = await press(q, 10n); assert.ok(n.ok, `${codeOf(n)} ${n.error} ${n.error?.cause}`); assert.deepEqual(await fits(q), { votes: 3, secret: 's', n: 2, v2: 'from 0' });
  // and back: the other side has its number, too
  const b = await refuses(q); assert.equal(typeof b.acknowledge, 'function'); await b.acknowledge(); assert.deepEqual(await fits(q), { votes: 1, secret: 's', note: 'mine', n: 2, v2: 'from 0' }); assert.ok((await press(q, 11n)).ok); w.stop();
});
test('version x "OK": what a later version put aside is not offered to a page that cannot read it', async () => {
  const { w, p } = await used(2), row = await changed(w, p); await row.acknowledge!(); const v2 = await refuses(p); assert.equal(typeof v2.acknowledge, 'function'); leave(p);
  // the data was written without a version since (as a page of the version before writes it), and the page before this one can use it
  await rawVault(p.s.vault).update(A, ID, () => ({ votes: 0, secret: 's' }), { shape: 0 }); const q = await w.page(p.d); await okay(q, 0); const r = await refuses(q); assert.equal(r.acknowledge, undefined); assert.ok(!r.advice.text.includes(NOTE.closedData.en)); await fits(q); w.stop();
});
test('version x a restore that takes the side of the backup: the data that was here is put aside with its number', async () => {
  const { w, p } = await used(0), file = await p.s.makeBackup(); assert.ok(file.ok); const o = { store: false, opts: { backup: 'remind' } }, b = await w.page(new PayDevice(w.bank), o); assert.ok((await b.s.restoreBackup(file.file, w.code)).ok); await okay(b, 0); assert.ok((await press(b, 20n)).ok); assert.ok((await press(b, 21n)).ok); const other = await b.s.makeBackup(); assert.ok(other.ok);
  assert.ok((await press(p, 30n)).ok); leave(p); const q = await w.page(p.d, o); await okay(q, 2); await q.s.vault.update(A, ID, (x: any) => ({ ...x, here: true })); let r = await q.s.restoreBackup(other.file, w.code); assert.equal(r.advice.code, 'backup-parted'); r = await q.s.restoreBackup(other.file, w.code); assert.equal(r.advice.code, 'restored', r.advice.text); assert.deepEqual(await fits(q), { votes: 3, secret: 's' });
  assert.ok((await press(q, 40n)).ok, 'the press brings it to version 2'); assert.deepEqual(await fits(q), { votes: 4, secret: 's', n: 2, v2: 'from 0' }); const no = await refuses(q); await no.acknowledge(); assert.deepEqual(await fits(q), { votes: 2, secret: 's', n: 2, v2: 'from 0', here: true }); assert.ok((await press(q, 41n)).ok);
  const back = await refuses(q); await back.acknowledge(); assert.equal((await fits(q)).votes, 4); w.stop();
});
test('a new version is opened while a request waits for the person: join() says that at once, with the way out, and not "wait, and load it again"', async () => {
  for (const how of ['conflict', 'part'] as const) {
    const { w, p } = await used(0); w.later(); assert.ok(!(await press(p, 7n)).ok); if (how === 'conflict') await p.s.vault.update(A, ID, (x: any) => ({ ...x, note: 'mine' })); else statuses.set(w.all().at(-1)!, 'FailFallible'); block(w.io); w.later(false); leave(p); const code = how === 'conflict' ? 'landed-but-changed' : 'partly-landed';
    const q = await w.page(p.d, { timing: { contractWaitMs: 20_000 } }), t = performance.now(), j: any = await join(q, 2); assert.equal(j.ok, false); assert.ok(performance.now() - t < 5_000, 'it does not wait for what does not end'); /* I865: and that it went in, and which one: after the "OK" nothing says so any more */ assert.deepEqual([j.advice.code, j.advice.text.replace(/ \(the request of \d\d:\d\d:\d\d\)$/, '(which)'), typeof j.acknowledge], [code, `${SAY[how === 'conflict' ? 'versionPerson' : 'versionPersonPart'].en}(which)`, 'function']); assert.match(j.advice.text, how === 'conflict' ? /already got onto the chain, so please do not make it again/ : /may have reached the chain, in whole or in part/); sentence(j.advice); assert.equal((await fits(q)).votes, 1);
    await j.acknowledge(); const r = await w.page(p.d); await okay(r, 2); assert.equal((await fits(r)).n, 2); assert.ok((await press(r, 8n)).ok); w.stop();
  }
});
test('a request landed in part and the data here is damaged, with no second place (I311): "OK" ends the request, and then the backup brings the data back', async () => {
  const { w, p } = await used(2, 1, new World(), { env: { copies: undefined }, opts: { backup: 'remind' } }), file: any = await p.s.makeBackup(); assert.ok(file.ok); w.later(); assert.ok(!(await press(p, 7n)).ok); statuses.set(w.all().at(-1)!, 'FailFallible');
  const level: any = p.d.level; if (level.status !== 'open') await level.open(); let hit = 0; for await (const [k] of level.iterator()) if (k.endsWith(ID) && k.includes(A)) { hit++; await level.put(k, 'garbage'); } assert.equal(hit, 1); block(w.io); w.later(false);
  const row = (await p.s.recover()).find((x) => x.advice.code === 'partly-landed'); assert.ok(row?.acknowledge); await row.acknowledge(); assert.deepEqual(await p.s.recover(), [], 'it is said again and again');
  const made = ((await rawVault(p.s.vault).record('closed')) as any).by; assert.deepEqual(Object.values(made).flat().map((x: any) => [x.value.votes, x.shape]), [[2, 2]], 'what the request made is put aside, with its number');
  const r = await press(p, 8n); assert.deepEqual([r.ok, r.advice.code], [false, 'unreadable'], codeOf(r)); const back = await p.s.restoreBackup(file.file, w.code); assert.ok(back.ok, back.advice.text); await okay(p, 2); assert.equal((await fits(p)).votes, 1); assert.ok((await press(p, 9n)).ok); w.stop();
});
test('every record of the start path is looked at when a page starts (I242): one that is damaged is said then, with a way on, and not at a press that can do nothing', async () => {
  const dir = new URL('../start/', import.meta.url), text = readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n'), kept = new Set([...text.matchAll(/\.record(?:<[^(]*>)?\('([a-z]+)'/g)].map((m) => m[1])), looked = JSON.parse(/const RECORDS = (\[[^\]]*\])/.exec(text)![1].replaceAll("'", '"')) as string[];
  assert.ok(kept.size >= 9, [...kept].join()); assert.deepEqual([...kept].filter((x) => !looked.includes(x)), []);
});
test('"app-outdated" has two meanings, and each has its own sentence: the store was written by a newer version of the app or of call-guard, and the network is a newer one', async () => {
  const io = memoryWorld(), b = new Browser(io); await usedStart(b); const l = b.levels.get(`${b.name}-call-guard@undeployed`)!, { levelPrivateStateProvider } = await import('@midnightntwrk/midnight-js-level-private-state-provider') as any, { deviceSecret } = await import('../vault/index.ts');
  const raw = levelPrivateStateProvider({ midnightDbName: `${b.name}-call-guard@undeployed`, privateStoragePasswordProvider: deviceSecret(`${b.name}-call-guard@undeployed`), accountId: b.coin, levelFactory: () => l }).forContract('0'.repeat(64)); await raw.set('cg~vault', { ...await raw.get('cg~vault'), v: 4 });
  for (const lang of ['ko', 'en'] as const) { b.lang = lang; const e = await b.refused(); assert.deepEqual([e.advice.code, e.advice.text, e.setAside], ['app-outdated', SAY.pageOld[lang], undefined], 'to begin afresh would leave good data behind'); }
  for (const e of upgraded()) { const a = adviceForFailure(new Error('x', { cause: e }), 'start-failed', 'en'); assert.deepEqual([a.code, a.text], ['app-outdated', textOf('app-outdated', 'en')], e.name); }
});
const voter = (v: number) => ({ version: v, migrate: migrate(v) }), left = (b: Browser) => forget(`call-guard-vault-secret:${b.name}-call-guard@undeployed`), ask = 'device-secret-changed';
test('setAside() x everything an app gives: a named request with a value of its own comes back with the backup of the old version, is waited for by the new one, and is not sent twice', async () => {
  for (const respelled of [false, true]) {
    const io = memoryWorld(), b = new Browser(io); b.hooks.nextState = (cur) => ({ ...cur, votes: cur.votes + 1 }); { const s = await b.start(), code = await b.ready(s); assert.ok(code); const j = await s.joinAsNew(VOTING, { votes: 0, secret: 's' }); assert.ok(j.ok); assert.ok((await j.contract.callTx.vote(1n)).ok);
      edit(io, (w) => { w.landOnSubmit = false; }); const r = await j.contract.callTxWith({ requestId: 'deposit', patchState: (x) => ({ ...x, amount: 5n }) }).vote('first'); assert.equal(codeOf(r), 'waiting checking'); await until('it is in the backup', () => b.shelf.puts.length > 0); await wait(60); s.stop(); }
    b.hooks.nextState = (cur) => { assert.equal(N(cur), 2); return { ...cur, votes: cur.votes + 1 }; }; await left(b); if (respelled) b.coin = bech32m('mn_shield-cpk_undeployed', COIN);
    await refusedStart(b, SAY.keyGone.en, NOTE.aside.en, ask); const s = await b.start(); assert.equal((await s.join(VOTING, voter(2))).ok, false); const got = await s.restoreBackup(null, b.codes[0]); assert.ok(got.ok, got.advice.text); const n = Object.keys({ ...io.read().landed, ...io.read().mempool }).length;
    block(io); edit(io, (w) => { w.landOnSubmit = true; }); await s.recover(); const j = await s.join(VOTING, voter(2)); assert.ok(j.ok, `${(j as any).advice?.code} ${(j as any).error}`); const now = await stateOf(s); assert.deepEqual({ votes: now.votes, amount: now.amount, n: now.n, v2: now.v2 }, { votes: 2, amount: 5n, n: 2, v2: 'from 0' }, 'what the request led to, in the shape of this version');
    const again = () => j.contract.callTxWith({ requestId: 'deposit', patchState: (x) => ({ ...x, amount: 5n }) }).vote('another nonce'), r: any = await again(); assert.equal(r.status, 'already-done', codeOf(r)); assert.equal(Object.keys(io.read().landed).length, n, 'one deposit'); assert.ok((await again()).ok); s.stop();
  }
});
test('setAside() x version: each set of stores has data of its own version, also when the app went on while one of them was left', async () => {
  const io = memoryWorld(), b = new Browser(io), s = await b.start(); await b.ready(s); const c = await fresh(s); assert.ok((await c.vote(1n)).ok); const old = await stateOf(s); await s.close();
  other(io, NEW); await refusedStart(b, SAY.networkReset.en, NOTE.asideReset.en, 'store-other-network'); const t = await b.start(); await b.ready(t); const k = await t.joinAsNew(VOTING, { votes: 0, secret: 'new', n: 2 }, { version: 2 }); assert.ok(k.ok); assert.equal((await k.contract.callTx.vote(1n)).ok, true); await t.close();
  other(io); await refusedStart(b, SAY.asideBack.en, NOTE.asideBack.en, 'store-other-network'); const u = await b.start(), j = await u.join(VOTING, voter(2)); assert.ok(j.ok); assert.deepEqual(await stateOf(u), { ...old, n: 2, v2: 'from 0' }); assert.deepEqual((await u.vault.network()).recorded?.genesis, GENESIS); u.stop();
});
test('patchState x a store that does not answer: nothing goes and the wallet is not asked; the value stays, is made once, and is in the envelope of the press that goes', async () => {
  for (const mode of ['silent', 'error'] as const) for (const way of ['back', 'without'] as const) {
    const { w, p } = await used(0, 1, new World(), { timing: { fileMs: 120, retryMs: 30_000 } }); let asked = 0; const at = { then: (y: any) => { asked++; return Promise.resolve().then(y); } } as any; p.f.window = at; const go = () => p.c!.callTxWith({ requestId: 'd', patchState: (x) => ({ ...x, amount: 5n }) }).reveal(asked), n = w.all().length;
    await wait(40); w.p.shelf.mode = mode; const held = w.p.shelf.text, r: any = await go(); assert.ok(!r.ok && r.status === 'not-sent', codeOf(r)); assert.equal(r.advice.code, 'backup-first', codeOf(r)); assert.deepEqual([w.all().length, asked, w.p.shelf.text === held], [n, 0, true]); assert.deepEqual((await p.s.guard.pending()).entries.length, 0);
    if (way === 'without') assert.equal((await p.s.continueWithout()).code, 'backup-without'); else w.p.shelf.mode = 'up';
    const q: any = await go(); assert.ok(q.ok, codeOf(q)); assert.equal(w.all().length, n + 1); assert.deepEqual(await fits(p), { votes: 2, secret: 's', amount: 5n }); w.p.shelf.mode = 'up'; if (way === 'without') { w.stop(); continue; }
    leave(p); const d = await w.page(new PayDevice(w.bank)), b = await d.s.restoreBackup(null, w.code); assert.ok(b.ok, b.advice.text); await d.s.recover(); await okay(d, 0); assert.deepEqual(await stored(d), { votes: 2, secret: 's', amount: 5n }, 'the other device has it'); w.stop();
  }
});
test('"OK" x requestId: until the person says it the same name does not go; after it the name is a new request, once', async () => {
  const { w, p } = await used(0), go = () => p.c!.callTxWith({ requestId: 'deposit', patchState: (x) => ({ ...x, amount: 5n }) }).reveal(`${Math.random()}`); w.later(); const one: any = await go(); assert.ok(!one.ok); await p.s.vault.update(A, ID, (x: any) => ({ ...x, note: 'mine' })); block(w.io); w.later(false); const n = w.all().length;
  for (let i = 0; i < 2; i++) { const r: any = await go(); assert.deepEqual([r.ok, r.advice.code, r.sendAgain, typeof r.acknowledge], [false, 'landed-but-changed', false, 'function']); } assert.equal(w.all().length, n);
  await (await go() as any).acknowledge(); const r: any = await go(); assert.ok(r.ok, codeOf(r)); assert.equal(w.all().length, n + 1); assert.deepEqual(await stored(p), { votes: 2, secret: 's', note: 'mine', amount: 5n });
  // the value the first one was made with is what was put aside, not the one of the app
  const no = await refuses(p); await no.acknowledge(); assert.deepEqual(await stored(p), { votes: 2, secret: 's', amount: 5n }); w.stop();
});
test('providers of one contract x a node that refuses: the keys that are looked at are those of that contract, for a call, a batch and a contract without private state', async () => {
  const { ContractState, ContractOperation } = await import('@midnightntwrk/ledger-v9') as any, { SerializedContractState } = await import('@midnightntwrk/midnight-js-types') as any;
  const key = new Uint8Array(readFileSync(new URL('./lace/contract/rolling/keys/use.verifier', import.meta.url))), odd = key.slice(); odd[odd.length - 1] ^= 1; const keys = (k: Uint8Array) => ({ getVerifierKeys: async (ids: string[]) => ids.map((i) => [i, k]) });
  const chain = new ContractState(); for (const c of ['vote', 'reveal']) { const o = new ContractOperation(); o.verifierKey = key; chain.setOperation(c, o); } const there = { contractState: SerializedContractState.fromBytes('v9', chain.serialize()) };
  for (const [mine, session, code] of [[key, odd, 'node-refused'], [odd, key, 'wrong-contract']] as const) {
    const io = memoryWorld(), b = new Browser(io), given: any = { ...fakeProviders(io, b.hooks), zkConfigProvider: keys(session), publicDataProvider: { queryContractState: async () => there } }, submit = given.midnightProvider.submitTx; let no = false;
    given.midnightProvider.submitTx = async (tx: any) => { if (no) throw Object.assign(new Error('Transaction submission error'), { name: 'SubmissionError', _tag: 'SubmissionError', cause: Object.assign(new Error('1010: Invalid Transaction: Custom error: 196'), { name: 'RpcError', code: 1010 }) }); return submit(tx); };
    const s = await b.start({ providers: given }), own = { zkConfigProvider: keys(mine) }; await b.ready(s); const j = await s.joinAsNew({ ...VOTING, providers: own }, { votes: 0, secret: 's' }), k = await s.join({ ...PLAIN, providers: own }); assert.ok(j.ok && k.ok); no = true;
    for (const go of [() => j.contract.callTx.vote(1n), () => j.contract.batch([{ circuit: 'vote', args: [2n] }, { circuit: 'reveal', args: [2n] }]), () => k.contract.callTx.vote(3n)]) { const r: any = await go(); assert.deepEqual([r.ok, r.advice.code, r.sendAgain], [false, code, code === 'node-refused'], codeOf(r)); if (code === 'wrong-contract') assert.equal(r.advice.text, SAY.contractUpdated.en); await wait(10); }
    s.stop();
  }
});

for (const [name, f] of tests) { const t = performance.now(); try { await f(); console.log(`ok ${name} (${Math.round(performance.now() - t)} ms)`); } catch (e) { console.log(`FAIL ${name}`); console.log(e); process.exitCode = 1; } }
