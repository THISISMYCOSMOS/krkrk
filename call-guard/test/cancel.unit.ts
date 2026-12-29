// I54: a call that waits for the proof or the wallet before anything was handed over. Was: the press hung for good when the
// prover or the wallet's balancing never answered, and every later press was refused ("another call is running") until the
// page was loaded again. Now a 'stalled' event says that nothing was sent yet, and cancel() stops it for sure: what was
// cancelled never goes, however late the proof or the wallet answers and whichever tab cancelled it; what was handed over
// cannot be cancelled. Exactly one of the two, decided in the journal under one lock.
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import './fast-kdf.ts';
import { FileJournalStore } from '../src/journal/file.ts';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore as createGuardCore0, CallCancelledError, InvariantError, NotSentError, PendingCallError, WalletRefusedError, wasNotSent, type GuardEvent } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { keyOf } from '../src/core/hash.ts';
import { entryInfo, sideKey, type JournalEntry, type JournalStore } from '../src/core/types.ts';
import { checkSubmittable, checkTransition } from '../src/core/invariants.ts';
const createGuardCore: typeof createGuardCore0 = (p, o) => createGuardCore0(p, { holdUntold: false, ...o }); // what this file tests is not I50 (told.unit.ts, invariants.prop.ts)

const stray: string[] = [];
process.on('unhandledRejection', (r) => { stray.push(String((r as Error)?.message ?? r)); });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const K = keyOf('c', 'p');
type Step = 'chain' | 'prove' | 'balance';
const stageOf = { chain: 'building', prove: 'proving', balance: 'wallet' } as const;

/** One device and one chain; the SDK's chain read, the prover and the wallet's balancing answer only when let (`let(step)`), unless open. */
function world(o: { journal?: JournalStore; hang?: Step[] } = {}) {
  const waiting: Record<Step, (() => void)[]> = { chain: [], prove: [], balance: [] };
  const w = {
    hang: new Set<Step>(o.hang ?? []), builds: 0, state: { total: 0n } as any, sent: [] as any[], chain: new Set<string>(), refuse: false, events: [] as GuardEvent[], claims: [] as string[],
    j: o.journal ?? (new MemoryJournalStore() as JournalStore),
    let(s: Step, n = 1) { w.hang.delete(s); for (const f of waiting[s].splice(0, n)) f(); },
    gate: (s: Step) => (w.hang.has(s) ? new Promise<void>((r) => { waiting[s].push(r); }) : Promise.resolve()),
    async at(s: Step, n = 1) { for (let i = 0; waiting[s].length < n; i++) { assert.ok(i < 1000, `nobody waits for ${s}`); await sleep(1); } },
    guard(extra: Record<string, unknown> = {}) {
      class Wallet { #name = 'w'; getCoinPublicKey() { return this.#name; } async balanceTx(tx: any) { await w.gate('balance'); return { ...tx, by: this.#name }; } } // (methods of a real wallet need their own `this`)
      const g = createGuardCore({
        privateStateProvider: { get: async () => w.state, set: async (_k: string, x: any) => { w.state = x; } },
        walletProvider: new Wallet(),
        proofProvider: { proveTx: async (tx: any) => { await w.gate('prove'); return tx; } },
        midnightProvider: { submitTx: async (f: any) => {
          if (w.refuse) throw Object.assign(new Error('no'), { type: 'DAppConnectorAPIError', code: 'Rejected' });
          assert.equal(f.by, 'w'); w.sent.push(f); w.chain.add(f.id); return f.id;
        } },
      } as any, {
        journal: w.j, liveness: nodeLiveness(), waitMs: 300, pollMs: 5, refusedSettleMs: 0, stallMs: 15, onEvent: (e: GuardEvent) => { w.events.push(e); },
        coinCheck: { claim: async (r: any) => { w.claims.push(r.label); return []; }, release: async (l: string) => { w.claims = w.claims.filter((x) => x !== l); } },
        chain: { genesis: async () => 'g', observe: async (ids: string[]) => { const id = ids.find((i) => w.chain.has(i)); return { time: new Date(), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; } } as any,
        sdk: {
          createUnprovenCallTx: async (_p: any, x: any) => { await w.gate('chain'); const id = `ab${(2 + w.builds++).toString(16).padStart(2, '0')}`; return { private: { nextPrivateState: { total: w.state.total + (x.args?.[0] ?? 1n) }, unprovenTx: { id, ttl: Date.now() + 600_000 } } }; },
          submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(await p.walletProvider.balanceTx(await p.proofProvider.proveTx(x.unprovenTx))),
          inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
        } as any,
        onlyBalances: true, ...extra,
      } as any);
      const press = (args: unknown[] = [1n], circuitId = 'pay') => g.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId, args } as any).then((v: any) => ({ v, e: undefined as any }), (e: any) => ({ v: undefined as any, e }));
      return { ...g, press };
    },
    entry: () => w.j.get(K) as Promise<JournalEntry | null>,
    stalls: () => w.events.filter((e) => e.kind === 'stalled') as Extract<GuardEvent, { kind: 'stalled' }>[],
    async stalled(n = 1) { for (let i = 0; w.stalls().length < n; i++) { assert.ok(i < 1000, 'no stalled event'); await sleep(1); } return w.stalls()[n - 1]; },
    books: () => [w.sent.length, Number(w.state.total)],
  };
  return w;
}
if (process.argv[2] === '--child') { // section 4, the process that calls: how each call ended, on stdout
  const w = world({ journal: new FileJournalStore(process.argv[3], 'a test password') }); let id = '';
  const g = w.guard({ stallMs: 0, onEvent: (e: GuardEvent) => { if (e.kind === 'journal') id = e.entry.id; } });
  w.gate = (s) => sleep(s === 'balance' ? 20 : 0) as Promise<void>;
  for (let i = Number(process.argv[4]); i > 0; i--) {
    const before = w.sent.length; const { e } = await g.press(); const sent = w.sent.length > before;
    if (sent) console.log(`sent ${id}`); if (e instanceof CallCancelledError) console.log(`cancelled ${e.entry.id}`); else if (e) { if (!(e instanceof PendingCallError)) throw e; i++; await sleep(2); }
  }
  process.exit(0);
}
let n = 0; const ok = (what: string) => { n++; console.log(`  ok ${what}`); };

console.log('1. nothing answers: told, cancelled, and the next press goes');
for (const step of ['chain', 'prove', 'balance'] as const) {
  const w = world({ hang: [step] }); const g = w.guard();
  const p = g.press(); await w.at(step);
  const s = await w.stalled();
  assert.deepEqual([s.stage, s.entry.phase, s.entry.id, 'nextPrivateState' in s.entry], [stageOf[step], step === 'chain' ? 'reserved' : 'built', (await w.entry())!.id, false]); assert.ok(s.ms >= 14, String(s.ms));
  const busy = await g.press([2n]); assert.ok(busy.e instanceof PendingCallError && wasNotSent(busy.e), 'while it waits, the next press is refused as before');
  const c = await g.cancel(s.entry.key, { id: s.entry.id });
  assert.deepEqual([c.cancelled, c.freed, c.reason], [true, true, undefined]);
  const { e } = await p; assert.ok(e instanceof CallCancelledError && e instanceof NotSentError && wasNotSent(e), String(e)); assert.equal(e.entry.id, s.entry.id);
  assert.deepEqual([await w.entry(), w.books(), w.claims], [null, [0, 0], []]);
  const again = await g.cancel(s.entry.key, { id: s.entry.id }); assert.ok(again.cancelled && again.freed, 'asked twice: the same answer');
  w.hang.clear(); const next = await g.press([2n]); assert.ok(next.v, String(next.e)); assert.deepEqual(w.books(), [1, 2], 'pressed at once, and only that one went');
  w.let(step, 9); await sleep(20); // the cancelled one's answer comes after all
  assert.deepEqual([w.books(), await w.entry(), w.claims.length], [[1, 2], null, 0], 'a late answer sends nothing, writes nothing and claims no coin');
  ok(`${step}: 'stalled' says ${stageOf[step]}, cancel() ends it, the next press goes at once, the late answer changes nothing`);
}
{ // the stage is told again when it changes, and not before the time
  const w = world({ hang: ['prove', 'balance'] }); const g = w.guard({ stallMs: 25 });
  const p = g.press(); await w.at('prove'); await w.stalled(); w.let('prove'); await w.at('balance'); await w.stalled(2);
  assert.deepEqual(w.stalls().map((x) => x.stage), ['proving', 'wallet']);
  w.let('balance'); assert.ok((await p).v); await sleep(40);
  assert.deepEqual([w.stalls().map((x) => x.stage), w.books()], [['proving', 'wallet', 'checking'], [1, 1]], 'nothing is cut off by itself: it answers, and it goes');
  const q = world(); const h = q.guard(); assert.ok((await h.press()).v); await sleep(30); assert.equal(q.stalls().length, 0, 'a quick one says nothing');
  const z = world({ hang: ['prove'] }); const y = z.guard({ stallMs: 0 }); const r = y.press(); await z.at('prove'); await sleep(40); assert.equal(z.stalls().length, 0, '0: never told'); z.let('prove'); assert.ok((await r).v);
  for (const bad of [-1, NaN, Infinity, '5']) assert.throws(() => world().guard({ stallMs: bad }), /stallMs/);
  ok("told once stallMs passed and at every change of stage after it; never cut off by itself; 0 turns it off");
}

console.log('2. handed over: not cancelled any more');
{
  const w = world(); const g = w.guard({ waitMs: 60 }); let id = '';
  const orig = w.chain.add.bind(w.chain); w.chain.add = (x: string) => { id = x; return w.chain; }; // relayed, not on chain yet
  const { e } = await g.press(); const s = (await w.entry())!; assert.equal(e.outcome, 'pending');
  const c = await g.cancel(K, { id: s.id });
  assert.deepEqual([c.cancelled, c.freed, c.reason], [false, false, 'handed-over']); assert.match(c.detail, /too late/);
  assert.deepEqual(await w.entry(), s, 'nothing changed'); orig(id);
  assert.deepEqual((await g.reconcile()).map((r) => r.outcome), ['stored']); assert.deepEqual(w.books(), [1, 1]);
  assert.deepEqual([(await g.cancel(K, { id: s.id })).reason, (await g.cancel(K, { id: 'x' })).reason], ['gone', 'gone']);
  ok("'handed-over', nothing changed, it lands and is saved; after that 'gone'");
}

console.log('3. another tab cancels');
{ // the tab that runs it never looks at the journal by itself: the last look before the hand-over is what stops it
  const w = world({ hang: ['balance'] }); const a = w.guard({ pollMs: 60_000 }), b = w.guard({ clock: { mono: () => performance.now() * 100, wall: () => Date.now(), sleep: (ms: number) => sleep(ms / 100) } });
  const p = a.press(); await w.at('balance'); const s = (await w.entry())!;
  const c = await b.cancel(K, { id: s.id });
  assert.deepEqual([c.cancelled, c.freed], [true, false], 'cancelled for sure, but the other tab still holds its lock'); assert.match(c.detail, /has not let go/);
  assert.ok((await w.entry())!.cancelled); assert.ok((await b.press()).e instanceof PendingCallError);
  w.let('balance'); const { e } = await p;
  assert.ok(e instanceof CallCancelledError, String(e)); assert.deepEqual([w.books(), await w.entry()], [[0, 0], null]);
  assert.ok((await b.press()).v); ok('cancelled in the journal: the other tab asks it right before the hand-over and sends nothing');
}
{ // the same while the SDK is still building: the 'built' write must not write over the mark
  const w = world({ hang: ['chain'] }); const a = w.guard({ pollMs: 60_000 }), b = w.guard({ clock: { mono: () => performance.now() * 100, wall: () => Date.now(), sleep: (ms: number) => sleep(ms / 100) } });
  const p = a.press(); await w.at('chain'); assert.equal((await b.cancel(K, { id: (await w.entry())!.id })).cancelled, true);
  w.let('chain'); const { e } = await p; assert.ok(e instanceof CallCancelledError, String(e)); assert.deepEqual([w.books(), await w.entry(), w.builds], [[0, 0], null, 1]);
  ok("cancelled while it was being built: the 'built' write asks first");
}
{ // looked at every pollMs: it lets go by itself
  const w = world({ hang: ['prove'] }); const a = w.guard(), b = w.guard(); const p = a.press(); await w.at('prove');
  const c = await b.cancel(K, { id: (await w.entry())!.id }); assert.deepEqual([c.cancelled, c.freed], [true, true]);
  assert.ok((await p).e instanceof CallCancelledError); w.hang.clear(); assert.ok((await b.press()).v, 'another tab can press at once'); w.let('prove', 9); await sleep(20); assert.deepEqual(w.books(), [1, 1]);
  ok('the tab that runs it sees the mark, lets go, and the next press goes from any tab');
}

console.log('4. cancel and hand-over at the same moment: exactly one of them');
{
  class Slow extends MemoryJournalStore { // every answer of the journal takes its own time
    async wait() { for (let i = Math.floor(Math.random() * 4); i > 0; i--) await new Promise((r) => setImmediate(r)); }
    override async get(k: string) { await this.wait(); const x = await super.get(k); await this.wait(); return x; }
    override async put(e: JournalEntry) { await this.wait(); await super.put(e); await this.wait(); }
  }
  let won = 0, late = 0;
  for (let i = 0; i < 300; i++) {
    const w = world({ hang: ['balance'], journal: new Slow() }); const a = w.guard({ stallMs: 0 }), b = i % 2 ? a : w.guard({ stallMs: 0 });
    const p = a.press(); await w.at('balance'); const id = (await w.entry())!.id;
    w.let('balance'); for (let k = i % 7; k > 0; k--) await new Promise((r) => setImmediate(r));
    const c = await b.cancel(K, { id }); const r = await p;
    if (c.cancelled) { won++; assert.ok(r.e instanceof CallCancelledError, String(r.e)); assert.deepEqual(w.books(), [0, 0], `round ${i}: cancelled, and it went`); }
    else { late++; assert.ok(r.v, String(r.e)); assert.ok(c.reason === 'handed-over' || c.reason === 'gone', String(c.reason)); assert.deepEqual(w.books(), [1, 1]); }
    assert.equal(await w.entry(), null);
  }
  assert.ok(won > 40 && late > 40, `both happen: ${won} cancelled, ${late} handed over`);
  ok(`300 rounds, same tab and another: ${won} cancelled (0 sent), ${late} handed over (1 sent, saved), never both`);
}

{ // two real processes on one journal folder: this one cancels what the other one is about to send
  const dir = mkdtempSync(join(tmpdir(), 'cg-cancel-')); const N = 60;
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--child', dir, String(N)], { stdio: ['ignore', 'pipe', 'inherit'] });
  let out = ''; child.stdout.on('data', (d) => { out += d; }); let over = false; const done = new Promise<void>((r) => child.on('exit', () => { over = true; r(); }));
  const j = new FileJournalStore(dir, 'a test password'); const g = world({ journal: j }).guard(); const cancelled = new Set<string>(), tried = new Set<string>(); let late = 0;
  while (!over) {
    const e = await j.get(K).catch(() => null);
    if (!e || tried.has(e.id) || e.phase !== 'built' || !e.mayCancel) { await sleep(1); continue; }
    tried.add(e.id); if (tried.size % 4 === 0) continue; await sleep(Math.random() * 40);
    const c = await g.cancel(K, { id: e.id }); if (c.cancelled) cancelled.add(e.id); else late++;
  }
  await done; const lines = out.trim().split('\n').map((l) => l.split(' ')); const of = (what: string) => lines.filter((l) => l[0] === what).map((l) => l[1]);
  const sent = of('sent'), ended = of('cancelled'); rmSync(dir, { recursive: true, force: true });
  assert.deepEqual(sent.filter((id) => cancelled.has(id)), [], 'a cancelled call was sent'); assert.deepEqual(new Set(ended), cancelled); assert.equal(sent.length + ended.length, N);
  assert.ok(cancelled.size > 2 && late > 2, `both happen: ${cancelled.size}, ${late}`);
  ok(`two processes, one journal folder: ${cancelled.size} of ${N} cancelled from the other process (0 sent), ${sent.length} sent, never both`);
}

console.log('5. what cannot be cancelled, and what is left behind');
{ // an entry of open() (whoever runs it does not ask before it sends): refused, nothing changed
  const w = world({ hang: ['balance'] }); const a = w.guard(); const p = a.press(); await w.at('balance');
  const e = (await w.entry())!; const { mayCancel, ...opened } = e; assert.equal(mayCancel, true); (w.j as MemoryJournalStore).m.clear(); await w.j.create(opened as JournalEntry);
  const c = await a.cancel(K, { id: e.id }); assert.deepEqual([c.cancelled, c.reason, (await w.entry())!.cancelled], [false, 'not-cancellable', undefined]); assert.match(c.detail, /open\(\)/);
  (w.j as MemoryJournalStore).m.clear(); await w.j.create(e); w.let('balance'); assert.ok((await p).v);
  ok('a call that open() runs: not-cancellable, nothing changed');
}
{ // the page died before anything was handed over: cancel() removes what it left (as reconcile() would)
  const w = world(); const g = w.guard(); const e = { key: K, id: 'dead', contractAddress: 'c', privateStateId: 'p', circuitId: 'pay', phase: 'built', mayCancel: true, owner: { pid: 1, host: 'elsewhere', run: 'r' }, network: 'g', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } as JournalEntry;
  await w.j.create(e); assert.deepEqual((await g.reconcile()).map((r) => r.outcome), ['busy'], 'its owner cannot be seen from here');
  const c = await g.cancel(K, { id: 'dead' }); assert.deepEqual([c.cancelled, c.freed, await w.entry()], [true, true, null]); assert.ok((await g.press()).v);
  await w.j.create({ ...e, cancelled: new Date().toISOString() }); assert.deepEqual((await g.reconcile()).map((r) => [r.outcome, r.reason]), [['dropped', 'never-sent']], 'a cancelled one goes whoever ran it');
  ok('a call whose page is gone: cancelled and removed; reconcile() removes a cancelled one too');
}
{ // another account's call; a journal that fails; wrong use
  const w = world({ hang: ['prove'] }); const a = w.guard(); const p = a.press(); await w.at('prove'); const e = (await w.entry())!;
  await assert.rejects(w.guard({ scope: 'other' }).cancel(K, { id: e.id }), /account/); assert.equal((await w.entry())!.cancelled, undefined);
  const put = w.j.put.bind(w.j); (w.j as any).put = async () => { throw new Error('EIO'); };
  await assert.rejects(w.guard().cancel(K, { id: e.id }), /EIO/, 'nothing is claimed by a guard that does not run it'); (w.j as any).put = put; // (the one that runs it: I325, below)
  for (const bad of [[''], [K], [K, {}], [K, { id: '' }]] as any[]) await assert.rejects(a.cancel(...(bad as [string, { id: string }])), /needs the key and id/);
  w.let('prove'); assert.ok((await p).v, 'the call went on as if nothing had been asked'); ok("another account's call and a failing journal: rejects, nothing claimed, the call goes on");
}
{ // I325: the guard that runs it needs no journal for that; its next press is another one, and goes
  for (const broken of ['put', 'get'] as const) {
    const w = world({ hang: ['prove'] }); const a = w.guard(); const p = a.press(); await w.at('prove'); const e = (await w.entry())!, was = (w.j as any)[broken]; (w.j as any)[broken] = async () => { throw new Error('EIO'); };
    assert.equal((await a.cancel(K, { id: e.id })).cancelled, true); assert.ok((await p).e instanceof CallCancelledError); (w.j as any)[broken] = was; w.let('prove'); await sleep(20); assert.deepEqual(w.books(), [0, 0], 'a late proof sends nothing'); await a.reconcile(); assert.ok((await a.press()).v);
  }
  ok('a journal that takes or gives nothing, and the guard that runs the call: cancelled, the late proof sends nothing, and the next press goes');
}
{ // I325: the call goes a step on at the very moment its cancel cannot be written: it asks this guard as well, and does not go
  const w = world({ hang: ['prove'] }); const a = w.guard(); const p = a.press(); await w.at('prove'); const e = (await w.entry())!, put = w.j.put.bind(w.j); let fail!: () => void; const failing = new Promise<void>((r) => { fail = r; });
  (w.j as any).put = async (x: JournalEntry) => { if (x.cancelled) { await failing; throw new Error('EIO'); } return put(x); }; const remove = w.j.remove.bind(w.j); (w.j as any).remove = async () => { throw new Error('EIO'); }; const c = a.cancel(K, { id: e.id }); await sleep(5); w.let('prove'); await sleep(20); /* (it waits for the decision) */ fail();
  assert.equal((await c).cancelled, true); assert.ok((await p).e instanceof CallCancelledError); await sleep(20); assert.deepEqual(w.books(), [0, 0], 'it was said to be stopped, and it went'); Object.assign(w.j, { put, remove }); await a.reconcile(); assert.ok((await a.press()).v);
  ok('a cancel that cannot be written while the call goes a step on: it is not sent');
}
{ // I325: once it is written that it goes, this guard's word alone is not enough: the journal cannot be read, so nothing is claimed, and it goes
  const w = world(); const a = w.guard(), reads = new AsyncLocalStorage<boolean>(), put = w.j.put.bind(w.j), get = w.j.get.bind(w.j); let c: Promise<any> | undefined;
  (w.j as any).get = async (k: string) => { if (reads.getStore()) throw new Error('EIO'); if (c) await sleep(30); return get(k); };
  (w.j as any).put = async (x: JournalEntry) => { await put(x); if (x.phase === 'submitting' && !c) { c = reads.run(true, () => a.cancel(K, { id: x.id })); c.catch(() => {}); } };
  assert.ok((await a.press()).v); await assert.rejects(c!, /EIO/, 'said to be stopped, and it went'); assert.deepEqual(w.books(), [1, 1]);
  ok('a cancel right after the write that it goes, and the journal cannot be read: nothing is claimed, and it goes');
}
{ // its entry vanished while it was proved (site data cleared): not sent, and not written anew
  const w = world({ hang: ['prove'] }); const a = w.guard(); const p = a.press(); await w.at('prove'); (w.j as MemoryJournalStore).m.clear(); w.let('prove');
  const { e } = await p; assert.ok(wasNotSent(e) && /entry is gone/.test(e.message), String(e)); assert.deepEqual([w.books(), await w.entry()], [[0, 0], null]);
  ok('its entry gone before the hand-over: not sent');
}
{ // beside a refused call, cancelled from another tab while the runner does not look: it asks right before it goes, and the refused one is not marked as passed
  const w = world(); const g = w.guard({ pollMs: 60_000, waitMs: 200 }); w.refuse = true; assert.ok((await g.press()).e instanceof WalletRefusedError); w.refuse = false; const r = (await w.entry())!;
  const other = w.guard({ clock: { mono: () => performance.now() * 100, wall: () => Date.now(), sleep: (ms: number) => sleep(ms / 100) } });
  w.hang.add('balance'); const p = g.press([5n]); await w.at('balance'); const c = await other.cancel(K, { id: (await w.entry())!.id }); assert.deepEqual([c.cancelled, c.freed], [true, false]); w.let('balance', 9); assert.ok((await p).e instanceof CallCancelledError);
  const aside = await w.j.get(sideKey(K, r.id)); assert.deepEqual([aside?.refused, aside?.passedBy, w.books()], [r.refused, undefined, [0, 0]]);
  ok('a refused call beside a cancelled one is not marked as passed by it');
}
{ // runtime checks (I54)
  const base = { key: K, id: 'a', phase: 'built', mayCancel: true } as JournalEntry; const at = new Date().toISOString();
  const no = (f: () => void) => assert.throws(f, (x: any) => x instanceof InvariantError && x.id === 'I54');
  checkTransition(base, { ...base, cancelled: at });
  no(() => checkTransition({ ...base, cancelled: at }, base)); no(() => checkTransition({ ...base, cancelled: at }, { ...base, cancelled: at, phase: 'submitting' })); no(() => checkTransition(base, { ...base, mayCancel: undefined }));
  no(() => checkTransition({ ...base, mayCancel: undefined }, { ...base, mayCancel: undefined, cancelled: at })); no(() => checkSubmittable({ ...base, phase: 'submitting', cancelled: at, txIds: ['ab'], ttl: at }, 'a', ['ab'], at));
  assert.deepEqual([entryInfo({ ...base, cancelled: at }).cancelled, entryInfo(base).mayCancel], [at, true]);
  ok('checkTransition / checkSubmittable: never taken back, never past the hand-over, only where the runner asks');
}
await sleep(20); assert.deepEqual(stray, [], 'no stray rejection');
console.log(`\ncancel: ${n}/${n} pass (I54)`);
