// join(spec, { adopt }): a person's data moved out of the store the app used before call-guard (start/adopt.ts, INVARIANTS I180-I182),
// in one process over the fake world of start.fixture.ts, the real vault and the official Level provider as the old store.
// In real Chromium, with tabs killed: test/adopt.browser.ts. On a devnet: test/devnet/adopt.ts.
//   node test/adopt.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { textOf, SAY } from '../start/advice.ts';
import { memoryCopies } from '../start/copies.ts';
import { isolatedLocks } from '../vault/locks.ts';
import { CELLS, SPEC, device, held, key, move, oldStore, said, used } from './adopt.cells.ts';
import { ADDR, COIN, PSID, memoryWorld, edit, fakeProviders, rawVault } from './start.fixture.ts';

let passed = 0;
const ok = (msg: string) => { passed++; console.log(`ok ${msg}`); };
const nothing = async (cg: any) => assert.deepEqual([(await rawVault(cg.vault).list()).entries.length, (await rawVault(cg.vault).listSigningKeys()).length], [0, 0], 'nothing is written');
const failed = (j: any, code: string) => { assert.equal(j.ok, false); assert.equal(j.advice.code, code, String(j.error)); return j; };

// ---- 1. the cells (the same ones the ways without adopt fail at: test/adopt.probe.ts)
for (const [name, cell] of Object.entries(CELLS)) { const [good, what] = await cell('adopt'); assert.ok(good, `${name}: ${what}`); ok(name); }

// ---- 2. when it is asked, with what, and how often
{
  const io = memoryWorld(), d = device(io), old = await used(), asked: unknown[] = [];
  const adopt = async (at: unknown) => { asked.push(at); return { state: await old.get(PSID), signingKey: await old.key(), journal: null }; };
  const tabs = await Promise.all([1, 2, 3].map(() => d.open())), js = await Promise.all(tabs.map((t) => t.join(SPEC, { adopt })));
  assert.deepEqual(js.map(said), ['joined', 'joined', 'joined']); assert.deepEqual(asked, [{ accountId: COIN }, { accountId: COIN }, { accountId: COIN }], 'three tabs: moved once, for this account; each page looks once whether the version before left a request (I280)');
  assert.equal((await rawVault(tabs[0].vault).meta(ADDR, PSID)).generation, 1);
  const j = js[0] as any; assert.equal((await j.contract.callTx.vote(1)).ok, true); assert.equal(asked.length, 4, 'a press looks at the old store once (I344)'); asked.length = 3; tabs.forEach((t) => t.stop());
  const later = await d.open(); assert.equal(said(await later.join(SPEC, { adopt })), 'joined'); assert.equal(asked.length, 4, 'it is here: looked at once in this page, and it is as it was (I210)'); assert.equal(said(await later.join(SPEC, { adopt })), 'joined'); assert.equal(asked.length, 4); assert.equal((await held(later)).votes, 6); later.stop();
  assert.deepEqual([await old.get(PSID), await old.key()], [{ votes: 5, secret: 'old' }, key('aa')], 'the old store is as it was');
  const fresh = await device(io).open(); const n = await fresh.joinAsNew(SPEC, { votes: 0, secret: 'new' }); assert.ok(n.ok); assert.equal(said(await fresh.join(SPEC, { adopt })), 'joined'); assert.equal((await held(fresh)).secret, 'new', 'what is stored here is not replaced'); assert.equal(asked.length, 5, 'only looked at for its journal (I280)'); fresh.stop();
  // all of it removed by the app: "no data here", and joining draws no new signing key for it either
  const gone = await device(io).open(), g = await gone.join(SPEC, { adopt }); assert.ok(g.ok); assert.equal(asked.length, 6, 'another device: asked there'); await gone.vault.forContract(ADDR).remove(PSID); await rawVault(gone.vault).removeSigningKey(ADDR);
  failed(await gone.join(SPEC, { adopt }), 'state-missing'); assert.equal((await held(gone)).key, null); assert.equal(asked.length, 6); gone.stop();
  ok('moved once for three tabs, with the account of this session, never again once something is stored; looked at once in a page; the old store is not touched');
}

// ---- 3. what the app's function gives
{
  const io = memoryWorld(), d = device(io), cg = await d.open({ timing: { contractWaitMs: 60 } }), text = SAY.adoptFailed.en;
  for (const none of [null, undefined, { state: null, signingKey: key('aa') }, { state: undefined, signingKey: null }]) failed(await cg.join(SPEC, { adopt: () => none as any }), 'state-missing');
  for (const forgot of [{ state: { votes: 5 } }, { votes: 5, secret: 'old' }, 'old', 7, { state: { votes: 5, secret: 'old' }, signingKey: null }, { state: { votes: 5, secret: 'old' }, signingKey: null, journal: '/a/folder' }]) assert.match(String(failed(await cg.join(SPEC, { adopt: () => forgot as any }), 'app-config').error), /give (\{ state, signingKey \}|journal as well)/);
  // a missing state of the old store thrown as an error, a store that is damaged, one that never answers: never "no data here"
  for (const name of ['PrivateStateNotFoundError', 'VaultStateMissingError', 'Error']) { const j = failed(await cg.join(SPEC, { adopt: async () => { throw Object.assign(new Error('x'), { name }); } }), 'join-failed'); assert.equal(j.advice.text, text); }
  assert.equal(failed(await cg.join(SPEC, { adopt: () => { throw new Error('at once'); } }), 'join-failed').advice.text, text);
  let late!: (x: any) => void; const t = performance.now(), slow = failed(await cg.join(SPEC, { adopt: () => new Promise((r) => { late = r; }) }), 'join-failed');
  assert.ok(performance.now() - t < 2_000 && slow.advice.text === text); late({ state: { votes: 99, secret: 'late' }, signingKey: null, journal: null }); await new Promise((r) => setTimeout(r, 30));
  await nothing(cg);
  // a value the journal cannot keep exactly is refused before it is moved, and the same page takes a Map (I235)
  const odd = failed(await cg.join(SPEC, { adopt: () => ({ state: { votes: 5, seen: { 'private words': () => 1 } }, signingKey: null, journal: null }) }), 'app-config'); assert.ok(!String(odd.error?.cause).includes('private words')); await nothing(cg);
  assert.equal(said(await cg.join(SPEC, { adopt: () => ({ state: { votes: 5, secret: 'old', seen: new Map([['private words', 1]]) }, signingKey: null, journal: null }) })), 'joined'); assert.deepEqual(await held(cg), { votes: 5, secret: 'old', key: 'fe' }, 'no old key: midnight-js draws one as before'); cg.stop();
  ok('nothing there: "no data here"; a function that throws or never answers: its own sentence, nothing written, a late answer is not used; a forgotten signingKey or a function in the state: "app-config", nothing written');
}

// ---- 4. before anything is asked: the contract is there, the network answers
{
  const io = memoryWorld(), d = device(io); let asked = 0; const adopt = () => { asked++; return { state: { votes: 5, secret: 'old' }, signingKey: null, journal: null }; };
  const at = async (query: () => Promise<unknown>) => { const cg = await d.open({ timing: { contractWaitMs: 5 } }, { providers: { ...fakeProviders(io), publicDataProvider: { queryContractState: query } } }), j = await cg.join(SPEC, { adopt }); await nothing(cg); cg.stop(); return j; };
  failed(await at(async () => null), 'wrong-contract'); failed(await at(async () => { throw new TypeError('fetch failed'); }), 'network-down'); failed(await at(() => new Promise(() => {})), 'network-down'); assert.equal(asked, 0); // (I203: it takes the question and says nothing)
  const cg = await d.open(); for (const bad of [[SPEC, { adopt: 1 }], [{ contractAddress: ADDR, compiledContract: {} }, { adopt: 1 }]] as any[]) await assert.rejects(cg.join(bad[0], bad[1]), /adopt is a function/); cg.stop();
  ok('an address nobody deployed at, or a network that does not answer: the old store is not asked and nothing is written; a wrong option throws at the developer');
}

// ---- 5. another signing key is stored for this contract: only the chain's word replaces it
{
  const other = { ...SPEC, privateStateId: 'second' }, nameOf = async (k: any) => k.value.slice(0, 2);
  const at = async (now: () => Promise<any>) => {
    const io = memoryWorld(), cg = await device(io).open({ authority: { now, nameOf } as any }); assert.ok((await cg.joinAsNew(other, { votes: 0, secret: 'x' })).ok); assert.equal((await held(cg)).key, 'fe');
    const j = await cg.join(SPEC, { adopt: () => ({ state: { votes: 5, secret: 'old' }, signingKey: key('aa'), journal: null }) }), h = await held(cg); cg.stop(); return [said(j), h.key, h.votes];
  };
  assert.deepEqual(await at(async () => ({ keys: ['aa'], counter: 0n })), ['joined', 'aa', 5], 'the old one manages the contract, the one here does not');
  assert.deepEqual(await at(async () => ({ keys: ['fe'], counter: 0n })), ['joined', 'fe', 5]); assert.deepEqual(await at(async () => ({ keys: ['aa', 'fe'], counter: 0n })), ['joined', 'fe', 5]); assert.deepEqual(await at(async () => ({ keys: ['99'], counter: 0n })), ['joined', 'fe', 5]);
  assert.deepEqual(await at(async () => { throw new TypeError('fetch failed'); }), ['network-down', 'fe', null], 'not to be told: nothing is moved yet');
  const io = memoryWorld(), cg = await device(io).open(); await rawVault(cg.vault).setSigningKey(ADDR, key('cc')); await rawVault(cg.vault).removeSigningKey(ADDR);
  assert.equal(said(await move(cg, await used(), 'adopt')), 'joined'); assert.equal((await held(cg)).key, 'aa'); cg.stop();
  ok('a different signing key here is replaced only when the chain takes the old one and not this one; not to be told: nothing is moved');
}

// ---- 6. after it: the reminder of a backup, and a restore that runs meanwhile
{
  const io = memoryWorld(), d = device(io), notices: (string | null)[] = [], cg = await d.open({}, { onBackup: (a) => void notices.push(a?.code ?? null) });
  assert.ok((await move(cg, await used(), 'adopt')).ok); for (let i = 0; i < 100 && !notices.includes('backup-missing'); i++) await new Promise((r) => setTimeout(r, 5)); assert.deepEqual(notices, ['backup-missing']); cg.stop();
  // a restore in another tab: the move waits, and then finds the state of the file
  const locks = isolatedLocks(), src = await device(io).open(); await src.joinAsNew(SPEC, { votes: 9, secret: 'file' }); const b = await src.makeBackup() as any; src.stop(); assert.ok(b.ok);
  let at!: () => void, go!: () => void; const there = new Promise<void>((r) => { at = r; }), gate = new Promise<void>((r) => { go = r; });
  const slow = (v: any) => new Proxy(v, { get: (o, p) => { const f = o[p]; return typeof f !== 'function' ? f : p === 'importRecord' ? async (...a: unknown[]) => { at(); await gate; return f.apply(o, a); } : f.bind(o); } });
  const d2 = device(io), one = await d2.open({ locks, store: slow }), two = await d2.open({ locks }); const restoring = one.restoreBackup(b.file, b.code); await there;
  let asked = 0; const joining = two.join(SPEC, { adopt: () => { asked++; return { state: { votes: 5, secret: 'old' }, signingKey: null, journal: null }; } }); await new Promise((r) => setTimeout(r, 40)); assert.equal(asked, 0, 'not beside a restore'); go();
  assert.equal((await restoring).advice.code, 'restored'); assert.equal(said(await joining), 'joined'); assert.equal((await held(two)).secret, 'file'); assert.equal(asked, 1, 'for its journal alone (I280)'); one.stop(); two.stop();
  // that restore ends half-way (its tab dies): the file has to be restored once more; the old value does not come in its place
  let hold!: () => void; const held3 = new Promise<void>((r) => { hold = r; }); let began!: () => void; const begun = new Promise<void>((r) => { began = r; });
  // dead from the first write on: a closed tab does not take back its own mark either
  let dead = false; const dies = (v: any) => new Proxy(v, { get: (o, p) => { const f = o[p]; return typeof f !== 'function' ? f : async (...a: unknown[]) => { if (dead) throw new Error('gone'); if (p !== 'importRecord') return f.apply(o, a); dead = true; began(); await held3; throw new Error('gone'); }; } });
  const d3 = device(io), l3 = isolatedLocks(), x = await d3.open({ locks: l3, store: dies }), y = await d3.open({ locks: l3 }), r3 = x.restoreBackup(b.file, b.code); await begun;
  const j3 = y.join(SPEC, { adopt: () => { asked++; return { state: { votes: 5, secret: 'old' }, signingKey: null, journal: null }; } }); await new Promise((r) => setTimeout(r, 40)); hold(); await r3; failed(await j3, 'restore-unfinished'); assert.equal(asked, 1, 'not asked again'); assert.equal((await held(y)).votes, null); x.stop(); y.stop();
  ok('moved data has the reminder of a missing backup at once; a restore that runs in another tab goes first, and its data is the one that is used');
}

// ---- 7. the app went back to its older version for a while (I210)
{
  const from = (old: any, o: { raw?: boolean; shape?: (s: any) => any } = {}) => ({ adopt: async () => { const s = await old.get(PSID); return { state: o.shape ? o.shape(s) : s, signingKey: await old.key(), journal: null, ...(o.raw ? { raw: s } : {}) }; } });
  const back = async (o: any = {}, now = o) => { const io = memoryWorld(), box = device(io), copies = memoryCopies(), d = { open: (x: any = {}) => box.open({ copies, ...x }) }, old = await used(), a = await d.open(), j = await a.join(SPEC, from(old, o)) as any; assert.ok(j.ok); assert.ok((await j.contract.callTx.vote(1)).ok); a.stop(); return { io, d, old, now: from(old, now) }; };
  { // both went on: nothing is replaced, the person says which; each way, and the way back
    for (const which of ['old', 'here'] as const) {
      const { d, old, now } = await back(); await old.p.forContract(ADDR).set(PSID, { votes: 9, secret: 'old' }); const b = await d.open(), r = failed(await b.join(SPEC, now), 'changed-elsewhere');
      assert.equal(r.advice.text, SAY.oldAppUsed.en); assert.equal((await held(b)).votes, 6, 'as it was'); assert.equal(typeof r.choose, 'function'); await assert.rejects(r.choose('both'));
      failed(await b.join(SPEC, now), 'changed-elsewhere'); // asked for as long as it is not decided
      const c = await r.choose(which); assert.equal(said(c), 'joined'); assert.equal((await held(b)).votes, which === 'old' ? 9 : 6); if (which === 'old') { assert.equal(await b.undoChange(SPEC), true); assert.equal((await held(b)).votes, 6, 'and back'); }
      b.stop(); const n = await d.open(); assert.equal(said(await n.join(SPEC, now)), 'joined', 'decided once'); n.stop(); assert.equal((await old.get(PSID)).votes, 9, 'the old store is only read');
    }
  }
  { // the state is the same, the key of the contract was replaced there: the chain says which one it takes
    const { d, old, now } = await back(); await old.p.setSigningKey(ADDR, key('bb')); const b = await d.open({ authority: { now: async () => ({ keys: ['bb'], counter: 1n }), nameOf: async (k: any) => k.value.slice(0, 2) } as any }); assert.equal(said(await b.join(SPEC, now)), 'joined'); assert.equal((await held(b)).key, 'bb'); b.stop();
  }
  { // not to be told now: joined as before. A request that is open, an old store that is gone or silent, a function that gives another answer each time
    const { d, old } = await back(); await old.p.forContract(ADDR).set(PSID, { votes: 9, secret: 'old' }); let n = 0;
    for (const adopt of [() => null, () => { throw new Error('gone'); }, () => ({ state: { votes: 9, secret: `${n++}` }, signingKey: null, journal: null })] as any[]) { const b = await d.open(); assert.equal(said(await b.join(SPEC, { adopt })), 'joined'); assert.equal((await held(b)).votes, 6); b.stop(); }
  }
  { // a request on it is open: the question waits, and an answer that comes while one is open changes nothing
    const { d, old, now } = await back(); await old.p.forContract(ADDR).set(PSID, { votes: 9, secret: 'old' }); const b = await d.open(), r = failed(await b.join(SPEC, now), 'changed-elsewhere');
    await b.guard.open({ contractAddress: ADDR, privateStateId: PSID, circuitId: 'vote', txIds: ['cafe01'], ttl: new Date(Date.now() + 600_000), nextPrivateState: { votes: 7, secret: 'old' }, phase: 'submitting' } as any);
    failed(await r.choose('old'), 'previous-call-open'); assert.equal((await held(b)).votes, 6); assert.equal(said(await b.join(SPEC, now)), 'joined'); b.stop();
  }
  { // ... and one that is over on the chain and waits for the person: the answer carries its "OK", and after it the same choice goes through
    const { io, d, old, now } = await back(); await old.p.forContract(ADDR).set(PSID, { votes: 9, secret: 'old' }); const b = await d.open(), r = failed(await b.join(SPEC, now), 'changed-elsewhere');
    await b.guard.open({ contractAddress: ADDR, privateStateId: PSID, circuitId: 'vote', txIds: ['cafe01'], ttl: new Date(io.read().chainTime + 600_000).toISOString(), nextPrivateState: { votes: 7, secret: 'old' }, phase: 'submitting' } as any);
    await b.vault.update(ADDR, PSID, (x: any) => ({ ...x, note: 'mine' })); edit(io, (w) => { w.landed.cafe01 = 9; }); const c = failed(await r.choose('old'), 'landed-but-changed');
    assert.equal(c.advice.text, SAY.choosePerson.en); assert.equal(typeof c.acknowledge, 'function'); await c.acknowledge(); assert.equal(said(await r.choose('old')), 'joined'); assert.equal((await held(b)).votes, 9); b.stop();
  }
  { // a newer version of the app gives the same old data another shape: with raw that is no change, and a real change is still seen
    const { d, old, now } = await back({ raw: true }, { raw: true, shape: (s: any) => ({ ...s, v: 2 }) }), b = await d.open(); assert.equal(said(await b.join(SPEC, now)), 'joined'); b.stop();
    await old.p.forContract(ADDR).set(PSID, { votes: 9, secret: 'old' }); const c = await d.open(); failed(await c.join(SPEC, now), 'changed-elsewhere'); c.stop();
  }
  ok('the old store changed since: nothing is mixed or replaced, the person chooses once, and undoChange() goes back; a replaced signing key comes by the word of the chain; where it cannot be told, joined as before');
}

// ---- 8. the sentence
for (const l of ['ko', 'en'] as const) assert.ok(SAY.adoptFailed[l] !== textOf('join-failed', l) && !/state|adopt|비공개 상태/i.test(SAY.adoptFailed[l]));
void edit; void oldStore;
console.log(`ok ${passed} groups: join({ adopt }) (I180-I182)`);
