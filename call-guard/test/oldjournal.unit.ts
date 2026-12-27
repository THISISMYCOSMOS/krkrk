// I280: an app that used call-guard's pieces (createCallGuard with a journal of its own) and moves to the start path with join(spec, { adopt }): nothing of that journal is brought over. As long as it
// holds a request of this contract, of whatever scope and in whatever state, or an entry that cannot be read, join() refuses before anything is written, and says to the developer what to do; once the old
// app has finished them, it goes on with what the old store has then. In Node (files) and in the browser (IndexedDB), over the fake chain.   node test/oldjournal.unit.ts
import './virtual-level.ts';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as core from '../src/index.ts';
import { IndexedDbJournalStore } from '../src/browser.ts';
import { webLocksLiveness } from '../src/lock/weblocks.ts';
import { isolatedLocks } from '../vault/locks.ts';
import { SAY } from '../start/advice.ts';
import type { StartSession } from '../start/index.ts';
import { bech32m } from '../start/spelling.ts';
import { ADDR, COIN, PSID, PW, edit, fakeProviders, memoryWorld, type Hooks, type WorldIo } from './start.fixture.ts';
import { chainOf, sdkOf } from './deploy.fixture.ts';
import { dirWorld, openNode } from './node.fixture.ts';
import { Browser } from './aside.fixture.ts';

const top = mkdtempSync(path.join(tmpdir(), 'cg-old-')); process.on('exit', () => rmSync(top, { recursive: true, force: true }));
let n = 0, passed = 0; const ok = (what: string) => { passed++; console.log(`ok I280 ${what}`); };
const SPEC = { contractAddress: ADDR, privateStateId: PSID, compiledContract: {} }, PLAIN = { contractAddress: ADDR, compiledContract: {} };

Object.defineProperty((globalThis as any).navigator, 'locks', { value: isolatedLocks(), configurable: true }); // of the version before, in the browser

/** An app of the version before, and the same app moved to the start path, over one chain. */
interface Kit { io: WorldIo; open(hooks?: Hooks, env?: object): Promise<StartSession>; journal(pw?: string): core.JournalStore; live?: () => core.Liveness }
/** dirWorld, which reads landOnSubmit from a file and does not write it. */
const holding = (dir: string): WorldIo => { const w = dirWorld(dir), file = path.join(dir, 'hold'); return { read: w.read, write: (x) => { w.write(x); if (x.landOnSubmit) rmSync(file, { force: true }); else writeFileSync(file, ''); } }; };
const KITS: Record<string, () => Kit> = {
  Node: () => { const at = path.join(top, `n${++n}`), io = holding(path.join(at, 'world')); return { io, journal: (pw = PW) => new core.FileJournalStore(path.join(at, 'old-journal'), pw), open: (hooks = {}, env = {}) => openNode({ world: path.join(at, 'world'), dir: path.join(at, 'data'), hooks, env }, { backup: 'remind' }) }; },
  browser: () => { const io = memoryWorld(), b = new Browser(io), name = `votes-of-old-${++n}`; return { io, live: webLocksLiveness, journal: (pw = PW) => new IndexedDbJournalStore(name, pw), open: (hooks = {}) => { b.hooks = hooks; return b.start({ backup: 'remind' }); } }; },
};
class App {
  k: Kit; stored: any = { votes: 0, secret: 'mine' }; asked = 0; deaf = false; scope: string | undefined = COIN;
  constructor(kit: () => Kit) { this.k = kit(); }
  store = { forContract: () => ({ get: async () => structuredClone(this.stored), set: async (_: string, v: unknown) => { this.stored = structuredClone(v); } }), setContractAddress() {} };
  /** The version before: a guard of its own over its own store and journal. */
  old(hooks: Hooks = {}) {
    const g = core.createCallGuard({ ...fakeProviders(this.k.io, hooks), privateStateProvider: this.store } as any, { journal: this.k.journal(), ...(this.scope === undefined ? {} : { scope: this.scope }), ...(this.k.live ? { liveness: this.k.live() } : {}), chain: { ...chainOf(this.k.io), observe: async (ids: string[]) => { if (this.deaf) throw new Error('fetch failed'); return chainOf(this.k.io).observe(ids); } }, sdk: sdkOf(this.k.io, hooks), waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, refusedSettleMs: 5 } as any);
    return { ...g, press: (arg: unknown, plain = false) => g.callTx({ compiledContract: {}, contractAddress: ADDR, circuitId: 'vote', ...(plain ? {} : { privateStateId: PSID }), args: [arg] } as any) };
  }
  /** A request of the version before that was handed over; the page was gone before the chain said anything. land: it is in a block; else nothing gets in, also what is sent again. */
  async cut(arg: unknown, { land = true, plain = false } = {}) {
    const before = this.landed(); edit(this.k.io, (w) => { w.landOnSubmit = land; });
    await this.old({ afterSubmit: () => { this.deaf = true; } }).press(arg, plain).then(() => assert.fail('it heard'), (e) => assert.ok(e instanceof core.CallNotStoredError, String(e)));
    this.deaf = false; if (land) assert.equal(this.landed(), before + 1);
  }
  landed = () => Object.keys(this.k.io.read().landed).length;
  give = async () => { this.asked++; return { state: structuredClone(this.stored), signingKey: null, journal: this.k.journal() }; };
  votes = async (s: StartSession) => (await s.vault.forContract(ADDR as any).get(PSID as any) as any)?.votes;
  async join(s: StartSession, adopt: any = this.give, spec: any = SPEC) { const j = await s.join(spec, { adopt }); if (!j.ok) throw Object.assign(new Error(`${j.advice.code}: ${j.error}`), { j }); return j.contract as any; }
  no = async (s: StartSession, adopt: any = this.give, spec: any = SPEC) => { const j = await s.join(spec, { adopt }); assert.ok(!j.ok, 'joined'); return j as Extract<typeof j, { ok: false }>; };
}
const done = (r: any) => { assert.ok(r.ok, `${r.advice?.code}: ${r.error}`); return r; };
/** Refused, with a sentence for the person and one for the developer, and nothing is here. */
const refused = async (a: App, s: StartSession, what: string, o: { adopt?: any; spec?: any; code?: string; text?: string; says?: RegExp } = {}) => {
  const landed = a.landed(), no = await a.no(s, o.adopt, o.spec); assert.deepEqual([no.advice.code, no.advice.text], [o.code ?? 'previous-call-open', o.text ?? SAY.oldCallsOpen.en], what);
  assert.match(String(no.error), o.says ?? /reconcile\(\).*until.*pending\(\).*empty.*acknowledge\(\)/s, what); assert.deepEqual([await a.votes(s), (await s.guard.pending()).entries.length, a.landed()], [undefined, 0, landed], `${what}: nothing is written or sent`); return no;
};
/** What the sentence says to do, with the app of before. */
const finish = async (a: App) => { for (let i = 0; i < 5 && (await a.old().pending()).entries.length; i++) { await a.old().reconcile(); for (const e of (await a.old().pending()).entries) if (e.landed !== undefined) await a.old().acknowledge(e.key, { id: e.id }); } assert.equal((await a.old().pending()).entries.length, 0); };

for (const [where, kit] of Object.entries(KITS)) {
  // ---- B1 of the third review: whoever's name the old app wrote into its journal (its own word for a user, an account in any spelling, none): the request landed, it is not saved, and pressed again it would go twice
  for (const scope of ['user-7', COIN, undefined, bech32m('mn_shield-cpk_undeployed', COIN), bech32m('mn_shield-cpk_preprod', COIN), 'ff'.repeat(32)]) {
    const a = new App(kit); a.scope = scope; done({ ok: await a.old().press('first') }); await a.cut('again'); assert.deepEqual([a.landed(), a.stored.votes], [2, 1], 'landed, and not saved'); const s = await a.k.open();
    await refused(a, s, `scope ${scope}`); for (const past of [await s.joinAsNew(SPEC, { votes: 0, secret: 'new' }), await s.join(SPEC)]) assert.deepEqual([past.ok, !past.ok && past.advice.text], [false, SAY.oldCallsOpen.en], 'no other way in goes past it on this page');
    await finish(a); assert.equal(a.stored.votes, 2, 'saved where it belongs'); const c = await a.join(s); assert.equal(await a.votes(s), 2); done(await c.callTx.vote('next')); assert.deepEqual([a.landed(), await a.votes(s), a.stored.votes], [3, 3, 2], 'the old store is only read'); await s.close();
  }
  ok(`${where}: a request that landed after the old app was closed stops the join under every scope; the old app ends it, then the join goes on with what is saved`);
  { // ---- in every state: not in a block yet; landed and nobody told; being made in another tab now; without private state
    const slow = new App(kit); await slow.cut('slow', { land: false }); const s1 = await slow.k.open(); await refused(slow, s1, 'on its way'); edit(slow.k.io, (w) => { for (const t of Object.keys(w.mempool)) w.landed[t] = 1; w.mempool = {}; w.landOnSubmit = true; }); await finish(slow); await slow.join(s1); assert.equal(await slow.votes(s1), 1); await s1.close();
    const told = new App(kit); await told.cut('told-not'); await told.old().reconcile(); assert.equal((await told.k.journal().list()).entries[0].landed !== undefined, true); const s2 = await told.k.open(); await refused(told, s2, 'landed, and nobody was told'); await finish(told); await told.join(s2); await s2.close();
    const busy = new App(kit); let go!: () => void; edit(busy.k.io, (w) => { w.landOnSubmit = true; }); const working = busy.old({ prove: new Promise<void>((r) => { go = r; }) }).press('proving'); await new Promise((r) => setTimeout(r, 40)); const s3 = await busy.k.open(); await refused(busy, s3, 'the old app is at work'); go(); await working; await busy.join(s3); assert.equal(await busy.votes(s3), 1, 'with what it did meanwhile'); await s3.close();
    const plain = new App(kit); await plain.cut('post', { plain: true }); const give = async () => ({ journal: plain.k.journal() }), s4 = await plain.k.open(); await refused(plain, s4, 'without private state', { adopt: give, spec: PLAIN }); await refused(plain, s4, 'nor with the state of another call of it'); await finish(plain); const c = await plain.join(s4, give, PLAIN); done(await c.callTx.vote('post')); assert.equal(plain.landed(), 2); await s4.close();
    ok(`${where}: on its way, landed and not told, being made right now, without private state: the same`);
  }
  { // ---- another contract's request is not in the way
    const a = new App(kit); await a.cut('x'); const j = a.k.journal(), [e] = (await j.list()).entries, key = 'ab'.repeat(32); await j.create({ ...e, key, contractAddress: 'b2'.repeat(32) }); await j.remove(e.key, e.id); const s = await a.k.open(); await a.join(s); await s.close(); ok(`${where}: a request of another contract is not in the way`);
  }
  { // ---- what cannot be told: refused, nothing is written, and there is a way on
    const a = new App(kit); await a.cut('x'); const s = await a.k.open();
    const forgot = await a.no(s, async () => ({ state: a.stored, signingKey: null })); assert.equal(forgot.advice.code, 'app-config'); assert.match(String(forgot.error), /journal as well.*or null if the app never used createCallGuard/s);
    await refused(a, s, 'another password', { adopt: async () => ({ state: a.stored, signingKey: null, journal: a.k.journal('Another-Pass!x9Q-99') }), code: 'join-failed', text: SAY.oldCallsUnread.en, says: /cannot be read.*password/s });
    await refused(a, s, 'no answer', { adopt: async () => ({ state: a.stored, signingKey: null, journal: { list: async () => { throw new Error('EIO'); } } }), code: 'join-failed', text: SAY.oldCallsUnread.en, says: /cannot be read/ });
    await refused(a, s, 'no state there, and a request', { adopt: async () => ({ state: null, signingKey: null, journal: a.k.journal() }) });
    for (const past of [await s.joinAsNew(SPEC, { votes: 0, secret: 'new' }), await s.join(SPEC)]) assert.equal(past.ok, false, 'went past it'); await finish(a);
    await a.join(s); assert.equal(await a.votes(s), 1); assert.ok((await s.joinAsNew(SPEC, { votes: 0, secret: 'new' })).ok); assert.equal(await a.votes(s), 1, 'kept'); await s.close(); ok(`${where}: a journal the app forgot to say, one that cannot be read: refused with a sentence, nothing written; then it goes on`);
  }
  { // ---- an old store without this state, and a request in the journal: "I am new here" waits for it too, and then goes
    const a = new App(kit); await a.cut('x'); const s = await a.k.open(), none = async () => ({ state: null, signingKey: null, journal: a.k.journal() }); await refused(a, s, 'no state', { adopt: none }); await finish(a); assert.equal((await a.no(s, none)).advice.code, 'state-missing'); assert.ok((await s.joinAsNew(SPEC, { votes: 0, secret: 'new' })).ok); await s.close(); ok(`${where}: no state in the old store: refused the same, then "I am new here" goes`);
  }
  { // ---- the person went back to the old app for a while, after the data was moved; and an old journal that is gone later is no dead end
    const a = new App(kit), s = await a.k.open(); await a.join(s); assert.equal(await a.votes(s), 0); await s.close(); await a.cut('back');
    const t = await a.k.open(), no = await a.no(t); assert.deepEqual([no.advice.text, await a.votes(t)], [SAY.oldCallsOpen.en, 0], 'as it was'); await finish(a); const back = await a.no(t); assert.equal(back.advice.text, SAY.oldAppUsed.en, 'then what was done there is the person\'s to choose (I210)'); assert.ok((await back.choose!('old')).ok); assert.equal(await a.votes(t), 1); await t.close();
    const u = await a.k.open(); await a.join(u, async () => ({ state: a.stored, signingKey: null, journal: { list: async () => { throw new Error('gone'); } } })); await u.close(); const v = await a.k.open(); await a.join(v, async () => { throw new Error('gone'); }); await v.close();
    ok(`${where}: a request that the old app made after the move stops the next page too; an old journal that is gone by then does not`);
  }
}
{ // ---- the page dies between any two writes of the move: the next one ends it
  for (let at = 1; ; at++) {
    const a = new App(KITS.Node); done({ ok: await a.old().press('one') }); let writes = 0, died = false; const dying = <T extends object>(o: T, names: string[]): T => new Proxy(o, { get: (x: any, k) => { const v = x[k]; return typeof v !== 'function' ? v : names.includes(String(k)) ? async (...r: unknown[]) => { if (died || ++writes === at) { died = true; throw new Error('died'); } return v.apply(x, r); } : v.bind(x); } });
    const one = await a.k.open({}, { wrap: (m: any) => ({ ...m, journal: dying(m.journal, ['create', 'put', 'remove']), store: (v: any) => dying(v, ['importRecord', 'record']) }) }).catch(() => null);
    if (one) { await one.join(SPEC, { adopt: a.give }).catch(() => {}); await one.close().catch(() => {}); } if (!died) { assert.ok(at > 2, `${at}`); ok(`a page that dies before write 1 to ${at - 1} of the move: the next page ends it`); break; }
    const s = await a.k.open(), c = await a.join(s); assert.equal(await a.votes(s), 1); done(await c.callTx.vote('two')); assert.deepEqual([a.landed(), await a.votes(s)], [2, 2], `write ${at}`); await s.close();
  }
}
console.log(`old journal: ${passed} ok`);
