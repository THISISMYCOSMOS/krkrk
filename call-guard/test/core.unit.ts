// Findings of a fresh review of src/ (docs/fixes/h-core.md), I310-I314: what the wallet answered while another tab stood on the lock, a decision over a damaged value, a lock
// another machine holds, what an app changes while its call is on the way, a database connection the browser closed.      node test/core.unit.ts [part]
import './virtual-clock.ts';
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { hostname, uptime } from 'node:os';
import path from 'node:path';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { FileJournalStore } from '../src/journal/file.ts';
import { IndexedDbJournalStore } from '../src/journal/indexeddb.ts';
import { InflightRegistry } from '../src/inflight.ts';
import { createGuardCore, CallNotStoredError, CoinConflictError, NotSentError, PendingCallError, RefusedCallLandedError, StaleDecisionError, WalletRefusedError, wasNotSent, type GuardEvent } from '../src/guard.ts';
import { TooLateError } from '../src/core/time.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { keyOf, stateHash } from '../src/core/hash.ts';
import { requestOf, sameRequest } from '../src/core/request.ts';
import { goLockOf, type JournalEntry } from '../src/core/types.ts';
import { tempDir } from './tmp.ts';
import { onlyBalances } from '../src/providers.ts';

const MIN = 60_000, stray: string[] = []; process.on('unhandledRejection', (r) => { stray.push(String((r as Error)?.stack ?? r)); });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), PW = 'correct horse battery';
const locked = () => Object.assign(new Error('User rejected the transaction'), { type: 'DAppConnectorAPIError', code: 'Rejected' }), nodeNo = () => new Error('1010: Invalid Transaction: Custom error: 103');
type Sent = { f: any; ok: (id?: string) => void; no: (e: unknown) => void };
/** One device: a journal, a store, a wallet that answers when it is told to, a chain. guard(): one more tab, or the page after a reload. */
let worlds = 0;
function world() {
  const live = nodeLiveness(), C = `c${worlds++}`, K = keyOf(C, 'p'); // (its own contract: the locks of this process are for all of it)
  const w = {
    live, C, K, j: new MemoryJournalStore(), state: { total: 0n } as any, damaged: false, account: 'me', sent: [] as Sent[], built: [] as any[], chain: new Map<string, string>(), builds: 0, height: 41 as number | undefined, asked: [] as any[], events: [] as GuardEvent[], coin: undefined as string | undefined,
    /** The chain (or the tab that asks it) does not answer until this has ended. */ gate: undefined as Promise<void> | undefined,
    guard(extra: Record<string, unknown> = {}) {
      const g = createGuardCore({
        privateStateProvider: { get: async () => { if (w.damaged) throw Object.assign(new Error('Decryption failed: the stored value'), { name: 'PrivateStateDecryptionError', reason: 'malformed' }); return structuredClone(w.state); }, set: async (_k: string, x: any) => { w.state = structuredClone(x); w.damaged = false; } },
        midnightProvider: { submitTx: (f: any) => new Promise((ok, no) => { w.sent.push({ f, ok: (id = f.id) => ok(id), no }); }) },
      } as any, {
        journal: w.j, liveness: live, waitMs: 40_000, pollMs: 1_000, refusedSettleMs: 0, onEvent: (e: GuardEvent) => { w.events.push(e); },
        chain: { genesis: async () => 'g', identity: async () => ({ network: 'g', origin: { hash: 'b1', time: new Date(0) }, height: w.height }),
          observe: async (ids: string[], over: any) => { w.asked.push(over); const gate = w.gate; const id = ids.find((i) => w.chain.has(i)); if (gate) await gate; return { time: new Date(), network: 'g', origin: { hash: 'b1', time: new Date(0) }, found: id ? { txId: id, status: w.chain.get(id), blockHeight: 3 } : null }; } } as any,
        sdk: {
          createUnprovenCallTx: async (_p: any, o: any) => { w.built.push(o); const id = `ab${(16 + w.builds++).toString(16)}`; return { private: { nextPrivateState: { total: w.state.total + 1n }, unprovenTx: { id, ttl: Date.now() + 10 * MIN } } }; },
          submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx),
          inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: w.coin ? [w.coin] : [], dust: [] }),
          txBytes: (f: any) => new TextEncoder().encode(JSON.stringify(f)), fromBytes: async (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)),
        } as any, ...extra,
      } as any);
      const press = (o: Record<string, unknown> = {}) => { const t = performance.now(); return g.callTx({ contractAddress: C, privateStateId: 'p', circuitId: 'pay', args: [1n], ...o } as any).then((v: any) => ({ v, e: undefined as any, ms: performance.now() - t }), (e: any) => ({ v: undefined as any, e, ms: performance.now() - t })); };
      return { ...g, press };
    },
    /** Another tab (or process): what it does is not this page's own work. */
    tab: (extra: Record<string, unknown> = {}) => w.guard({ liveness: nodeLiveness(), ...extra }),
    async handed(n = 1) { for (let i = 0; w.sent.length < n; i++) { assert.ok(i < 60, `the wallet was handed ${w.sent.length} of ${n}`); await sleep(1_000); } await sleep(20); return w.sent[n - 1]; },
    entry: () => w.j.get(K) as Promise<JournalEntry | null>,
    /** Another tab stands on a lock until let() is called. */
    async stand(key: string = K) { const other = nodeLiveness(); let let_!: () => void; const p = new Promise<void>((r) => { let_ = r; }); let on = false; const it = (async () => { while (typeof await other.withLock(key, async () => { on = true; await p; return 1; }) === 'symbol') await sleep(1); })(); while (!on) await sleep(1); return async () => { let_(); await it; }; },
    books: () => [w.chain.size, Number(w.state.total)],
  };
  return w;
}
const said = (r: { outcome: string; reason?: string }) => `${r.outcome}/${r.reason ?? ''}`;
const only = process.argv[2]; const red: string[] = []; let n = 0;
async function part(name: string, fn: () => Promise<void>) {
  if (only !== undefined && !name.startsWith(only)) return;
  try { await fn(); n++; console.log(`ok ${name}`); } catch (e) { red.push(name); console.log(`not ok ${name}\n   ${String((e as Error)?.message ?? e).split('\n').slice(0, 12).join('\n   ')}`); }
}

// ---- I310: what the wallet or the node answered is not lost because another tab has the lock
for (const [what, no, reason, again] of [['the person refused it', locked, 'hand-over-refused', 1], ['the node refused it', nodeNo, 'node-refused', 0]] as const) await part(`I310 ${what} while another tab stood on the private state for 50 s: nothing sends it again by itself`, async () => {
  const w = world(), a = w.guard(), b = w.tab({ lookupMs: 60_000 }); const p = a.press(); const s = await w.handed();
  // the other tab: its watch settles this very entry, and stands still for 50 s in the middle of it (a frozen tab: its chain reader is waited for that long, I343)
  let go!: () => void; w.gate = new Promise((r) => { go = r; }); const other = b.reconcile(); await sleep(10); w.gate = undefined; setTimeout(() => go(), 50_000);
  s.no(no()); const { e, ms } = await p;
  assert.ok(e instanceof CallNotStoredError && e.outcome === 'busy', String(e)); assert.ok(ms < 34_000, `the press is answered in time (${Math.round(ms)} ms)`); assert.match(e.message, /refused/);
  const more = await a.press({ args: [2n] }); assert.ok(more.e instanceof PendingCallError && wasNotSent(more.e), String(more.e)); assert.ok(more.ms < 1_000, `said at once (${Math.round(more.ms)} ms)`);
  await other; assert.equal(w.sent.length, 1, 'the tab that stood still sent the refused transaction again when it went on');
  await sleep(2_000); const x = (await w.entry())!; assert.equal(typeof x.noResend, 'string', 'the refusal is not in the journal'); assert.equal(x.refusedBy, again ? undefined : 'node');
  const c = w.guard(); for (let i = 0; i < 3; i++) { const [r] = await c.reconcile(); assert.equal(said(r), `pending/${reason}`); await sleep(MIN); } assert.equal(w.sent.length, 1, 'after a reload nothing sends it either');
  const q = c.press(); const s2 = await w.handed(2); assert.equal(s2.f.id === s.f.id, !!again, again ? 'a press of the same request sends the same bytes' : 'the node refused these bytes: a new transaction'); w.chain.set(s2.f.id, 'SucceedEntirely'); s2.ok(); const r = await q; assert.ok(r.v ?? (again && r.e.settled?.outcome === 'stored'), String(r.e)); assert.deepEqual(w.books(), [1, 1]);
});
await part('I310 the wallet refuses a send again while another tab stands on the lock for minutes: it is journaled when the lock is free', async () => {
  const w = world(), a = w.guard(); const p = a.press(); (await w.handed()).no(new Error('Remote API shut down')); assert.equal(said((await p).e), 'pending/not-on-chain');
  const t = a.reconcile(); const s2 = await w.handed(2); assert.equal(s2.f.id, w.sent[0].f.id); const let_ = await w.stand(); s2.no(locked()); await sleep(3 * MIN);
  const b = w.tab(), q = await b.press(); assert.ok(q.e instanceof PendingCallError, String(q.e)); assert.equal(w.sent.length, 2);
  await let_(); await sleep(2_000); await t; assert.equal(typeof (await w.entry())!.noResend, 'string', 'the refusal is not in the journal'); const [r] = await w.guard().reconcile(); assert.equal(said(r), 'pending/hand-over-refused'); assert.equal(w.sent.length, 2);
});
await part('I310 the person refuses it after the press was answered, while another tab stands in the middle of settling it: that tab does not send it again', async () => {
  const w = world(), a = w.guard(); const p = a.press(); const s = await w.handed(); const { e } = await p; assert.equal(said(e), 'pending/no-wallet-answer', String(e));
  let go!: () => void; w.gate = new Promise((r) => { go = r; }); const other = w.tab().reconcile(); await sleep(10); w.gate = undefined; s.no(locked()); await sleep(50_000); go(); await other; await sleep(2_000);
  assert.equal(w.sent.length, 1, 'sent again after it was refused'); assert.equal(typeof (await w.entry())!.noResend, 'string');
});
await part('I310 the wallet accepts it under an id of its own while another tab has the lock: the id is journaled afterwards', async () => {
  const w = world(), a = w.guard(); const p = a.press(); const s = await w.handed(); const let_ = await w.stand(); s.ok('00ffee'); const { e } = await p; assert.equal(e?.outcome, 'busy', String(e)); await let_(); await sleep(2_000);
  assert.deepEqual((await w.entry())!.txIds, ['00ffee', s.f.id]);
});
await part('I310 a tab that never lets go: the refusal waits as long as the transaction can land, and no longer', async () => {
  const w = world(); let tries = 0; const live = { ...w.live, withLock: (k: string, fn: any) => { if (k === w.K) tries++; return w.live.withLock(k, fn); } }; const a = w.guard({ liveness: live }); const p = a.press(); const s = await w.handed(); const let_ = await w.stand(); s.no(locked()); assert.equal((await p).e.outcome, 'busy');
  await sleep(5 * MIN); let was = tries; await sleep(MIN); assert.ok(tries > was, 'given up'); await sleep(10 * MIN); was = tries; await sleep(10 * MIN); assert.equal(tries, was, 'it goes on for ever'); await let_();
});
await part('I310 the page that heard the refusal is closed while another tab still has the lock (LIMITS): the refusal is lost, the same bytes may go again and land once, and whoever looks is told so', async () => {
  const w = world(); let closed = false, close!: (x?: unknown) => void; const gone = new Promise((r) => { close = r; }), a = w.guard({ liveness: { ...w.live, withLock: (k: string, fn: any) => (closed ? new Promise(() => {}) : w.live.withLock(k, (...x: any[]) => Promise.race([fn(...x), gone]))) } }); const p = a.press(); const s = await w.handed(); const let_ = await w.stand(); s.no(locked());
  const { e } = await p; assert.equal(e.outcome, 'busy'); assert.match(e.message, /refused it/); closed = true; close(); await let_(); await sleep(2_000); assert.equal((await w.entry())!.noResend, undefined);
  const c = w.tab(), rows = c.reconcile(), again = await w.handed(2); assert.equal(again.f.id, s.f.id, 'never another transaction'); w.chain.set(s.f.id, 'SucceedEntirely'); again.ok(); assert.equal(said((await rows)[0]), 'stored/landed-untold', 'it landed, and a person has to hear it'); assert.deepEqual(w.books(), [1, 1]);
});
await part('I310 the journal cannot be written when the refusal comes, and can a moment later: journaled then', async () => {
  const w = world(), put = w.j.put.bind(w.j); let broken = 0; w.j.put = async (e: JournalEntry) => { if (broken > 0 && (e.refused || e.noResend)) { broken--; throw new Error('quota'); } return put(e); };
  const a = w.guard(); const p = a.press(); const s = await w.handed(); broken = 1; s.no(locked()); const { e } = await p; assert.ok(e instanceof CallNotStoredError, String(e)); await sleep(2_000); assert.equal(typeof (await w.entry())!.noResend, 'string');
});

// ---- I311: a decision over a stored value that is damaged
const partly = async () => { const w = world(), g = w.guard(), p = g.press(); const s = await w.handed(); w.damaged = true; w.chain.set(s.f.id, 'FailFallible'); s.ok(); const { e } = await p; assert.equal(e?.outcome, 'undecidable', String(e)); return { w, g, e, seen: { id: e.entry.id, storedHash: e.storedHash } }; };
for (const [what, action, want] of [["'store'", 'store', 1n], ["'drop'", 'drop', null], ['{ set }', { set: { total: 7n } }, 7n]] as const) await part(`I311 part of a call landed and the stored value is damaged: resolve(${what}) ends it`, async () => {
  const { w, g, e, seen } = await partly(); assert.match(e.message, /damaged/, 'what is shown says that the value is damaged');
  const [r] = await g.reconcile(); assert.deepEqual([said(r), r.storedHash], ['undecidable/fail-fallible', seen.storedHash]); assert.match(r.detail, /damaged/);
  const x = await g.resolve(w.K, action as any, seen); assert.equal(x.journal, 'removed'); assert.equal(await w.entry(), null);
  assert.equal(w.damaged, want === null); if (want !== null) assert.equal(w.state.total, want);
  if (want === null) { w.state = { total: 5n }; w.damaged = false; } // a backup brings it back
  const q = g.press({ args: [9n] }); const s = await w.handed(2); w.chain.set(s.f.id, 'SucceedEntirely'); s.ok(); assert.ok((await q).v, 'the next request goes');
});
await part('I311 the value was whole when it was shown and is damaged when the person decides (or the other way round): asked again', async () => {
  const { w, g, seen } = await partly(); w.damaged = false; await assert.rejects(g.resolve(w.K, 'drop', seen), StaleDecisionError);
  const [r] = await g.reconcile(); assert.equal(r.storedHash, stateHash({ total: 0n })); w.damaged = true; await assert.rejects(g.resolve(w.K, 'drop', { id: seen.id, storedHash: r.storedHash! }), StaleDecisionError); assert.ok(await w.entry());
});
await part('I311 discard() of an entry of another network, with the stored state that was shown, over a damaged value', async () => {
  const w = world(), g = w.guard(); const next = { total: 1n }; await w.j.create({ key: w.K, id: 'x', contractAddress: w.C, privateStateId: 'p', circuitId: 'pay', phase: 'submitted', owner: w.live.me(), prevHash: stateHash({ total: 0n }), nextHash: stateHash(next), nextPrivateState: next, txIds: ['ab01'], ttl: new Date(Date.now() + MIN).toISOString(), network: 'another', era: 'v9', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } as any);
  w.damaged = true; await assert.rejects(g.discard(w.K, { id: 'x', storedHash: stateHash({ total: 0n }) }), StaleDecisionError); assert.ok(await w.entry()); assert.equal((await g.discard(w.K, { id: 'x' }))?.action, 'discard'); assert.equal(await w.entry(), null);
});

// ---- I312: a lock of another machine is not judged by when this one was started
await part('I312 a machine that was just started does not take the lock another machine is refreshing', async () => {
  const dir = tempDir('core-host-'), up = uptime() * 1_000, j = new FileJournalStore(dir, PW, { holdStaleMs: up + 60 * MIN }), f = path.join(dir, 'k.hold'), of = (o: object) => JSON.stringify({ pid: 4242, host: 'the-other-machine', run: 'r', start: 't1', thread: '4242.1', at: Date.now() - up - 5_000, n: 'n', ...o });
  writeFileSync(f, of({})); assert.equal(await j.hold('k'), null, 'taken although its owner may be at work'); assert.ok(existsSync(f));
  writeFileSync(f, of({ at: Date.now() - up - 61 * MIN })); const old = await j.hold('k'); assert.ok(old, 'past holdStaleMs it is free, as ever'); await old!();
  writeFileSync(f, of({ host: hostname(), pid: process.pid, run: 'x' })); const own = await j.hold('k'); assert.ok(own, 'a lock of this machine from before it was started is free at once'); await own!();
});

// ---- I313: what goes is what was pressed
await part("I313 an app that changes its arguments after callTx(): the pressed ones are sent, and are the journal's request", async () => {
  const w = world(), g = w.guard(), bytes = new Uint8Array([1, 2]), to = { n: 5n, bytes, list: [1n, { a: 'x' }] }, args: unknown[] = [to, Buffer.from([7, 8])], was = structuredClone([to, new Uint8Array([7, 8])]);
  const p = g.press({ args }); bytes[0] = 99; to.n = 6n; (to.list[1] as any).a = 'y'; (args[1] as Uint8Array)[0] = 0; args.push('more'); const s = await w.handed();
  const sent = w.built[0].args; assert.deepEqual([sent[0], new Uint8Array(sent[1]), sent.length], [was[0], was[1], 2]); assert.equal(sameRequest((await w.entry())!, requestOf('pay', was)), true, 'the journal names another request than the one that went');
  w.chain.set(s.f.id, 'SucceedEntirely'); s.ok(); assert.ok((await p).v);
});
await part('I313 the same for the arguments inside a batch, and what cannot be copied stays what the app gave', async () => {
  const w = world(), g = w.guard(), one = { n: 1n }, args = [one]; const p = g.batch({ contractAddress: w.C, privateStateId: 'p', calls: [{ circuitId: 'a', args }, { circuitId: 'b' }] } as any); p.catch(() => {}); one.n = 2n; const s = await w.handed(); assert.equal(w.built[0].calls[0].args[0].n, 1n); w.chain.set(s.f.id, 'SucceedEntirely'); s.ok(); await p;
  class Handle { ptr = 1; } const h = new Handle(), loop: any = { h }; loop.self = loop; const f = () => 1, q = g.press({ args: [h, loop, f, new Map([[1, 2]])] }); const s2 = await w.handed(2), got = w.built[1].args; assert.equal(got[0], h); assert.equal(got[1].h, h); assert.equal(got[1].self, got[1]); assert.equal(got[2], f); assert.equal(got[3].get(1), 2); w.chain.set(s2.f.id, 'SucceedEntirely'); s2.ok(); assert.ok((await q).v);
});
await part('I313 open(): the states given are the ones of that moment', async () => {
  const w = world(), g = w.guard(), prev = { total: 0n }, next = { total: 1n }; const p = g.open({ contractAddress: w.C, privateStateId: 'p', circuitId: 'pay', args: [1n], txIds: ['ab77'], ttl: Date.now() + 10 * MIN, prevPrivateState: prev, nextPrivateState: next }); next.total = 9n; prev.total = 9n; await p; const e = (await w.entry())!;
  assert.deepEqual([e.nextHash, e.nextPrivateState, e.prevHash], [stateHash({ total: 1n }), { total: 1n }, stateHash({ total: 0n })]);
});
await part('I250 open() before the bytes go: the height of that moment is journaled, whatever the clock of the device says', async () => {
  const w = world(), g = w.guard(); await g.open({ contractAddress: w.C, privateStateId: 'p', circuitId: 'pay', args: [1n], txIds: ['ab77'], ttl: Date.now() + 10 * MIN, prevPrivateState: { total: 0n }, nextPrivateState: { total: 1n } }); assert.equal((await w.entry())!.since, 41);
  await g.reconcile(); assert.equal(w.asked.at(-1).since, 41);
  const v = world(); await v.guard().open({ contractAddress: v.C, privateStateId: 'p', circuitId: 'pay', id: 'x', phase: 'submitted', txIds: ['ab77'], ttl: Date.now() + 10 * MIN, prevPrivateState: { total: 0n }, nextPrivateState: { total: 1n } }); assert.equal(typeof (await v.entry())!.since, 'string', 'one that went before: nobody knows from which height');
  const u = world(); u.height = undefined; await u.guard().open({ contractAddress: u.C, privateStateId: 'p', circuitId: 'pay', txIds: ['ab77'], ttl: Date.now() + 10 * MIN, prevPrivateState: { total: 0n }, nextPrivateState: { total: 1n } }); assert.equal((await u.entry())!.since, undefined);
});
/** The hand-over waits for the decision lock, which another tab has for `ms`. */
const heldUp = async (w: ReturnType<typeof world>, extra: Record<string, unknown>, ms: number, then: () => void) => { let on: Promise<unknown> | undefined; const g = w.guard({ ...extra, beforeHandOver: async () => { const let_ = await w.stand(goLockOf(keyOf(w.C, 'p', 'me'))); on = sleep(ms).then(async () => { then(); await let_(); }); } }); const r = g.press(); const x = await Promise.race([r, w.handed().then((s) => s, () => null)]); await on; return { g, r, x }; };
await part('I199 the account is changed while the hand-over waits for a lock: not sent', async () => {
  const w = world(), { r } = await heldUp(w, { scope: 'me', scopeNow: () => w.account }, 5_000, () => { w.account = 'another'; }); const { e } = await r; assert.ok(wasNotSent(e), String(e)); assert.match(e.message, /account/); assert.equal(w.sent.length, 0, 'sent with the approval of another account'); assert.equal((await w.j.list()).entries.length, 0, 'nothing of it is left');
});
await part('I199 held up for as long, with the same account: it goes, and the wallet was asked again', async () => {
  const w = world(); let asked = 0; const { r } = await heldUp(w, { scope: 'me', scopeNow: (when: string) => { if (when === 'hand-over') asked++; return 'me'; } }, 5_000, () => {}); const s = await w.handed(); assert.equal(asked, 2); w.chain.set(s.f.id, 'SucceedEntirely'); s.ok(); assert.ok((await r).v);
});
await part('I35 a refused call lands while the hand-over of the next one waits for the lock: not sent beside it', async () => {
  const w = world(), a = w.guard(), p = a.press({ args: ['first'] }); const s = await w.handed(); s.no(locked()); assert.ok((await p).e instanceof WalletRefusedError);
  const g = w.guard({ beforeHandOver: async () => { const let_ = await w.stand(goLockOf(w.K)); void sleep(5_000).then(() => { w.chain.set(s.f.id, 'SucceedEntirely'); return let_(); }); } }); const { e } = await g.press({ args: ['second'] }); assert.ok(e instanceof RefusedCallLandedError, String(e)); assert.equal(w.sent.length, 1, 'both land');
});
await part('I199 the lock is not free at any try: it ends, and nothing was sent', async () => {
  const w = world(); let asked = 0; const g = w.guard({ scope: 'me', scopeNow: async (when: string) => { if (when === 'hand-over') { asked++; const let_ = await w.stand(goLockOf(keyOf(w.C, 'p', 'me'))); void sleep(5_000).then(let_); } return 'me'; } }); const { e, ms } = await g.press(); assert.ok(wasNotSent(e), String(e)); assert.equal(asked, 4); assert.ok(ms < 25_000); assert.equal(w.sent.length, 0); assert.equal((await w.j.list()).entries.length, 0);
});
await part('I192 the time of the transaction runs out while the hand-over waits for the lock: not sent', async () => {
  const w = world(); const inspect = (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }), sdk = { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { total: 1n }, unprovenTx: { id: 'ab01', ttl: Date.now() + 10_100 } } }), submitTxAsync: async (p: any, x: any) => { await p.walletProvider.balanceTx(x.unprovenTx); return p.midnightProvider.submitTx(x.unprovenTx); }, inspect, txBytes: (f: any) => new TextEncoder().encode(JSON.stringify(f)), fromBytes: async () => null };
  const live = w.live, core = createGuardCore({ privateStateProvider: { get: async () => ({ total: 0n }), set: async () => {} }, walletProvider: { balanceTx: onlyBalances(async (x: any) => x) }, midnightProvider: { submitTx: async (f: any) => { w.sent.push({ f, ok: () => {}, no: () => {} }); return f.id; } } } as any, { journal: w.j, liveness: live, waitMs: 1_000, pollMs: 100, sdk, chain: { genesis: async () => 'g', observe: async () => ({ time: new Date(), network: 'g', found: null }) }, beforeHandOver: async () => { const let_ = await w.stand(goLockOf(w.K)); void sleep(9_900).then(let_); } } as any);
  const e = await core.callTx({ contractAddress: w.C, privateStateId: 'p', circuitId: 'pay' } as any).then(() => null, (x: any) => x); assert.ok(e instanceof TooLateError, String(e)); assert.equal(w.sent.length, 0);
});
await part('I199 open(): the account is changed while it waits out a refused call: nothing journaled, do not submit', async () => {
  const w = world(), g = w.guard({ scope: 'me', scopeNow: () => w.account, refusedSettleMs: 30_000 }); const p = g.press(); (await w.handed()).no(locked()); assert.ok((await p).e instanceof WalletRefusedError);
  setTimeout(() => { w.account = 'another'; }, 10_000); const e = await g.open({ contractAddress: w.C, privateStateId: 'p', circuitId: 'other', args: [], txIds: ['ab77'], ttl: Date.now() + 10 * MIN, prevPrivateState: { total: 0n }, nextPrivateState: { total: 1n } }).then(() => null, (x: any) => x);
  assert.ok(e instanceof NotSentError, String(e)); assert.match(e.message, /account/); assert.ok(!(await w.j.list()).entries.some((x) => x.txIds?.includes('ab77')));
});
await part('coinCheck: the coin of a call that may still land is not free for another one; it is once the call is settled, refused or over', async () => {
  const f = path.join(tempDir('core-coin-'), 'inflight.json'), left = () => JSON.parse(existsSync(f) ? readFileSync(f, 'utf8') : '[]').length; const w = world(); w.coin = 'c0'; const g = w.guard({ coinCheck: new InflightRegistry(f) }); const p = g.press(); const s = await w.handed(); s.no(new Error('Remote API shut down')); assert.equal(said((await p).e), 'pending/not-on-chain');
  const q = await g.press({ privateStateId: 'q' }); assert.ok(q.e instanceof CoinConflictError, String(q.e ?? 'sent')); assert.equal(w.sent.length, 1);
  w.chain.set(s.f.id, 'SucceedEntirely'); assert.equal((await g.reconcile())[0].outcome, 'stored'); assert.equal(left(), 0, 'settled: free');
  const r = g.press({ privateStateId: 'q' }); (await w.handed(2)).no(locked()); assert.ok((await r).e instanceof WalletRefusedError); assert.equal(left(), 0, 'refused: the wallet has its coins back');
  const x = g.press({ privateStateId: 'r' }); (await w.handed(3)).no(new Error('gone')); await x; assert.equal(left(), 1); await sleep(15 * MIN); const rs = await g.reconcile(); assert.ok(rs.some((y) => y.outcome === 'dropped'), JSON.stringify(rs.map(said))); assert.equal(left(), 0, 'dropped: free');
  const y = g.press({ privateStateId: 's' }), s4 = await w.handed(4); assert.equal((await y).e?.outcome, 'pending'); assert.equal(left(), 1, 'the wallet has not said a word'); s4.no(locked()); await sleep(2_000); assert.equal(left(), 0, 'refused late: free');
});

// ---- I314: the browser closed the connection of the journal
{
  const K = keyOf('c', 'p'), e = (id: string) => ({ key: K, id, contractAddress: 'c', privateStateId: 'p', circuitId: 'pay', phase: 'built', owner: { pid: 0, host: 'h', run: 'r' }, createdAt: '1', updatedAt: '1' }) as JournalEntry;
  const conn = (s: IndexedDbJournalStore): Promise<IDBDatabase> => (s as any).db, exists = async (name: string) => (await indexedDB.databases()).some((d) => d.name === name);
  const drop = (name: string) => new Promise<string>((r) => { const q = indexedDB.deleteDatabase(name); q.onsuccess = () => r('deleted'); q.onblocked = () => r('blocked'); q.onerror = () => r('error'); });
  await part('I314 the browser closes the connection: the next use opens it again, with what was there', async () => {
    const s = new IndexedDbJournalStore('i314-a', PW); assert.equal(await s.create(e('one')), true); const t = await s.tag('x'); (await conn(s)).close();
    assert.equal((await s.get(K))?.id, 'one'); (await conn(s)).close(); await s.put({ ...e('one'), circuitId: 'other' }); (await conn(s)).close(); const l = await Promise.all([s.list(), s.list(), s.get(K)]); assert.equal(l[0].entries[0].circuitId, 'other'); assert.equal(l[2]?.id, 'one'); (await conn(s)).close(); await s.remove(K, 'one'); assert.equal(await s.get(K), null); assert.equal(await s.tag('x'), t);
    assert.equal((await new IndexedDbJournalStore('i314-a', PW).list()).unreadable.length, 0);
  });
  await part('I314 another page wants to delete it or to bring it to a new version: this one lets go', async () => {
    const s = new IndexedDbJournalStore('i314-b', PW); await s.create(e('one')); assert.equal(await Promise.race([drop('i314-b'), sleep(5_000).then(() => 'waits')]), 'deleted');
    await assert.rejects(s.get(K), /gone.*reload/i); await assert.rejects(s.create(e('two')), /gone.*reload/i); assert.equal(await exists('i314-b'), false, 'made again by a page that was not reloaded');
    const u = new IndexedDbJournalStore('i314-c', PW); await u.create(e('one')); const v2 = await new Promise<IDBDatabase>((ok, bad) => { const r = indexedDB.open('i314-c', 2); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); r.onblocked = () => bad(new Error('blocked')); }); await assert.rejects(u.list(), /newer version.*reload/i); v2.close();
  });
  await part('I314 cleared and made again by a new page: the old page does not write into it with its old key', async () => {
    const s = new IndexedDbJournalStore('i314-d', PW); await s.create(e('one')); (await conn(s)).close(); assert.equal(await drop('i314-d'), 'deleted'); const fresh = new IndexedDbJournalStore('i314-d', PW); await fresh.create(e('new')); await assert.rejects(s.put(e('one')), /reload/i); assert.equal((await fresh.get(K))?.id, 'new');
  });
}
await sleep(1_000); assert.deepEqual(stray, []);
if (red.length) { console.log(`${red.length} red`); process.exit(1); }
console.log(`${n} ok`); process.exit(0);
