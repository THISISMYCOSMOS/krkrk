// I261: an app that used call-guard's pieces (createCallGuard with a journal of its own) and moves to the start path with join(spec, { adopt }): what was under way
// there, what landed and nobody was told of, and what the wallet refused goes on here; when that cannot be told, join() refuses with a sentence. In Node (files) and
// in the browser (IndexedDB), over the fake chain.   node test/oldjournal.unit.ts
import './fast-kdf.ts';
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
let n = 0, passed = 0; const ok = (what: string) => { passed++; console.log(`ok I261 ${what}`); };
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
const heldOnce = (r: any) => { assert.ok(!r.ok, 'it went a second time'); assert.deepEqual([r.status, r.advice.text.startsWith(SAY.earlierLandedHeld.en)], ['already-done', true], r.advice.text); };

for (const [where, kit] of Object.entries(KITS)) {
  { // ---- landed, and the process of the version before was gone (the review's D3)
    const a = new App(kit); done({ ok: await a.old().press('first') }); await a.cut('again'); assert.deepEqual([a.landed(), a.stored.votes], [2, 1], 'landed, and not saved');
    const s = await a.k.open(), c = await a.join(s); assert.equal(await a.votes(s), 2, 'saved here'); assert.equal((await s.guard.pending()).entries.length, 1, 'and it waits to be told');
    heldOnce(await c.callTx.vote('again')); assert.equal(a.landed(), 2, 'not sent twice'); done(await c.callTx.vote('again')); assert.deepEqual([a.landed(), await a.votes(s)], [3, 3], 'told: now it is a new wish'); assert.equal(a.stored.votes, 1, 'the old store is only read'); await s.close();
    const t = await a.k.open(), c2 = await a.join(t); assert.equal((await t.guard.pending()).entries.length, 0, 'brought once: what was told does not come back, although it is in the old journal still'); done(await c2.callTx.vote('again')); await t.close();
    ok(`${where}: a request that landed after the version before was closed: saved here, told once, and not sent a second time`);
  }
  { // ---- not in a block yet; another request goes beside nothing; it lands later
    const a = new App(kit); await a.cut('slow', { land: false }); const s = await a.k.open(), c = await a.join(s); const r = await c.callTx.vote('other'); assert.ok(!r.ok); assert.equal(r.advice.code, 'previous-call-open', r.advice.text); assert.equal(a.landed(), 0);
    edit(a.k.io, (w) => { for (const t of Object.keys(w.mempool)) w.landed[t] = 1; w.mempool = {}; w.landOnSubmit = true; }); heldOnce(await c.callTx.vote('slow')); assert.deepEqual([a.landed(), await a.votes(s)], [1, 1]); done(await c.callTx.vote('other')); assert.equal(await a.votes(s), 2); await s.close();
    ok(`${where}: one that is still on its way: nothing goes past it here either, and it is saved here when it lands`);
  }
  { // ---- the version before saw it land, and nobody was told
    const a = new App(kit); await a.cut('told-not'); await a.old().reconcile(); assert.equal(a.stored.votes, 1); assert.equal((await a.k.journal().list()).entries[0].landed !== undefined, true);
    const s = await a.k.open(), c = await a.join(s); done(await c.callTx.vote('else')); heldOnce(await c.callTx.vote('told-not')); assert.deepEqual([a.landed(), await a.votes(s)], [2, 2]); await s.close();
    ok(`${where}: one that landed there and nobody was told of: another request goes, this one is told once`);
  }
  { // ---- without private state: there is only the journal to give
    const a = new App(kit); await a.cut('post', { plain: true }); const s = await a.k.open(), give = async () => ({ journal: a.k.journal() }), c = await a.join(s, give, PLAIN);
    heldOnce(await c.callTx.vote('post')); assert.equal(a.landed(), 1); done(await c.callTx.vote('post')); assert.equal(a.landed(), 2); await s.close(); ok(`${where}: a contract without private state: the same, with { journal } alone`);
  }
  { // ---- what cannot be told: refused, nothing is written, and there is a way on
    const a = new App(kit); await a.cut('x'); const s = await a.k.open(), nothing = async (what: string) => assert.deepEqual([await a.votes(s), (await s.guard.pending()).entries.length], [undefined, 0], what);
    const forgot = await a.no(s, async () => ({ state: a.stored, signingKey: null })); assert.equal(forgot.advice.code, 'app-config'); assert.match(String(forgot.error), /journal as well.*or null if the app never used createCallGuard/s); await nothing('not said');
    const wrong = await a.no(s, async () => ({ state: a.stored, signingKey: null, journal: a.k.journal('Another-Pass!x9Q-99') })); assert.deepEqual([wrong.advice.code, wrong.advice.text], ['join-failed', SAY.oldCallsUnread.en]); await nothing('another password');
    const silent = await a.no(s, async () => ({ state: a.stored, signingKey: null, journal: { list: async () => { throw new Error('EIO'); } } })); assert.equal(silent.advice.text, SAY.oldCallsUnread.en); await nothing('no answer');
    assert.match(String((await a.no(s, async () => ({ state: { shape: 'new' }, raw: a.stored, signingKey: null, journal: a.k.journal() }))).error), /shape of the old store/); await nothing('another shape');
    for (const past of [await s.joinAsNew(SPEC, { votes: 0, secret: 'new' }), await s.join(SPEC)]) assert.equal(past.ok, false, 'went past it'); await nothing('"I am new here" does not go past it');
    const c = await a.join(s); assert.equal(await a.votes(s), 1); assert.ok((await s.joinAsNew(SPEC, { votes: 0, secret: 'new' })).ok); assert.equal(await a.votes(s), 1, 'kept'); heldOnce(await c.callTx.vote('x')); await s.close(); ok(`${where}: a journal the app forgot to say, one that cannot be read, a state of another shape: refused with a sentence, nothing written; then it goes on`);
  }
  { // ---- the version before is at work in another tab or process
    const a = new App(kit); let go!: () => void; edit(a.k.io, (w) => { w.landOnSubmit = true; }); const working = a.old({ prove: new Promise<void>((r) => { go = r; }) }).press('proving'); await new Promise((r) => setTimeout(r, 40));
    const s = await a.k.open(), no = await a.no(s); assert.deepEqual([no.advice.code, no.advice.text], ['previous-call-open', SAY.oldCallsAtWork.en]); assert.equal(await a.votes(s), undefined); go(); await working; assert.equal(a.stored.votes, 1);
    await a.join(s); assert.equal(await a.votes(s), 1, 'with what it did meanwhile'); await s.close(); ok(`${where}: the version before is still making a request: refused until it is done, then with its result`);
  }
  { // ---- the person went back to the version before for a while, after the data was moved
    const a = new App(kit), s = await a.k.open(); await a.join(s); assert.equal(await a.votes(s), 0); await s.close(); await a.cut('back');
    const t = await a.k.open(), c = await a.join(t); assert.equal(await a.votes(t), 1); heldOnce(await c.callTx.vote('back')); assert.equal(a.landed(), 1); await t.close(); ok(`${where}: a request of the version before that was made after the move comes too`);
  }
  { // ---- whose request it is: journaled without a scope, or under another spelling of this account; another account's stays where it is
    for (const scope of [undefined, bech32m('mn_shield-cpk_undeployed', COIN)]) { const a = new App(kit); a.scope = scope; await a.cut('mine'); const s = await a.k.open(), c = await a.join(s); heldOnce(await c.callTx.vote('mine')); assert.equal(await a.votes(s), 1); await s.close(); }
    const a = new App(kit); a.scope = 'ff'.repeat(32); await a.cut('theirs'); const s = await a.k.open(), c = await a.join(s); assert.equal((await s.guard.pending()).entries.length, 0); done(await c.callTx.vote('theirs')); await s.close(); ok(`${where}: without a scope or under another spelling of this account: brought; another account's: left there`);
  }
}
{ // ---- the page dies between any two writes of the move: the next one ends it
  for (let at = 1; ; at++) {
    const a = new App(KITS.Node); await a.cut('die'); let writes = 0, died = false; const dying = <T extends object>(o: T, names: string[]): T => new Proxy(o, { get: (x: any, k) => { const v = x[k]; return typeof v !== 'function' ? v : names.includes(String(k)) ? async (...r: unknown[]) => { if (died || ++writes === at) { died = true; throw new Error('died'); } return v.apply(x, r); } : v.bind(x); } });
    const one = await a.k.open({}, { wrap: (m: any) => ({ ...m, journal: dying(m.journal, ['create', 'put', 'remove']), store: (v: any) => dying(v, ['importRecord', 'record']) }) }).catch(() => null);
    if (one) { await one.join(SPEC, { adopt: a.give }).catch(() => {}); await one.close().catch(() => {}); } if (!died) { assert.ok(at > 4, `${at}`); ok(`a page that dies before write ${1} to ${at - 1} of the move: the next page ends it, and the request is not sent twice`); break; }
    const s = await a.k.open(), c = await a.join(s); heldOnce(await c.callTx.vote('die')); assert.deepEqual([a.landed(), await a.votes(s)], [1, 1], `write ${at}`); await s.close();
  }
}
console.log(`old journal: ${passed} ok`);
