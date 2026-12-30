// I110: the node refuses a call (its pool turned the bytes away: usually another transaction changed the same contract first).
// Was: the entry stayed an open sent call until TTL + margin, so every press on that private state was refused for about 12
// minutes, while a call the WALLET refused let the next one go after 30 s. Now both go the same way: the entry is kept and marked,
// the next press asks the chain about it, again right before its own bytes go, and makes a new transaction. Never by itself, and
// nothing is removed on the node's word: it answers 1010 for a copy of a landed transaction too.   node test/noderefused.unit.ts
import assert from 'node:assert/strict';
import { Effect, Data } from 'effect';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore, isNodeRejection, CallNotStoredError, PendingCallError, RefusedCallLandedError, wasNotSent, wasRefused, type GuardEvent } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { keyOf } from '../src/core/hash.ts';
import { checkTransition } from '../src/core/invariants.ts';
import { type JournalEntry, type JournalStore } from '../src/core/types.ts';
import { adviceForError, adviceForOutcome, detailOf } from '../start/advice.ts';

// what the wallet SDK rejects with (wallet-sdk-node-client in wallet-sdk-capabilities, run by effect): the node's words are only inside
class SubmissionError extends Data.TaggedError('SubmissionError')<{ message: string; cause?: unknown }> {}
class TransactionInvalidError extends Data.TaggedError('TransactionInvalidError')<{ message: string }> {}
const rpc = (n: number) => Object.assign(new Error(`1010: Invalid Transaction: Custom error: ${n}`), { name: 'RpcError', code: 1010, data: `Custom error: ${n}` });
const bare = (cause: unknown) => new SubmissionError({ message: 'Transaction submission error', cause });
const made = new Map<unknown, unknown>();
const fiber = (cause: unknown) => made.get(cause) ?? bare(cause);
const reject = (cause: unknown) => Effect.runPromise(Effect.fail(bare(cause))).then(() => null, (e) => e);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (is: () => boolean) => { for (let i = 0; i < 1000 && !is(); i++) await sleep(2); };
const K = keyOf('c', 'p'); const HOUR = 3_600_000;
const shutDown = () => new Error('Remote API shut down');
const locked = () => Object.assign(new Error('Wallet is locked'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'Wallet is locked' });
type Sent = { id: string; f: any; ok: () => void; no: (err: unknown) => void };
/** One device; the wallet answers by `wallet`: ok (relayed, landed), gone (nothing left, error), locked (refused), relayed (refused, but the bytes went), silent. */
function world() {
  const w = {
    builds: 0, state: { total: 0n } as any, sent: [] as Sent[], chain: new Set<string>(), says: (): unknown => fiber(rpc(104)), up: true, wallet: 'ok' as 'ok' | 'gone' | 'locked' | 'silent' | 'node', skew: 0, slept: 0, onSleep: null as null | (() => void), events: [] as GuardEvent[], j: new MemoryJournalStore() as JournalStore,
    guard({ reload = false, ...extra }: Record<string, unknown> = {}) {
      const g = createGuardCore({
        privateStateProvider: { get: async () => w.state, set: async (_k: string, x: any) => { w.state = x; } },
        midnightProvider: { submitTx: (f: any) => new Promise((ok, no) => { const s = { id: f.id, f, ok: () => { w.chain.add(f.id); ok(f.id); }, no }; w.sent.push(s); if (w.wallet === 'ok') s.ok(); else if (w.wallet === 'node') no(w.says()); else if (w.wallet === 'gone') no(shutDown()); else if (w.wallet === 'locked') no(locked()); }) },
      } as any, {
        journal: w.j, liveness: nodeLiveness(), waitMs: 40, pollMs: 2, refusedSettleMs: 0, onEvent: (e: GuardEvent) => { w.events.push(e); },
        // virtual time on top of the real one: a hold of the settling window passes at once
        // (reload: a page of its own, whose monotonic clock starts elsewhere: it has only the times in the entry)
        clock: { mono: () => performance.now() + w.skew - (reload ? 1e13 : 0), wall: () => Date.now() + w.skew, sleep: async (ms: number) => { w.skew += ms; w.slept += ms; w.onSleep?.(); await sleep(0); } },
        chain: { genesis: async () => 'g', observe: async (ids: string[]) => { if (!w.up) throw new Error('indexer down'); const id = ids.find((i) => w.chain.has(i)); return { time: new Date(Date.now() + w.skew), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; } } as any,
        sdk: {
          createUnprovenCallTx: async (_p: any, _o: any) => { const id = `ab${(2 + w.builds++).toString(16).padStart(4, '0')}`; return { private: { nextPrivateState: _o.privateStateId === undefined ? undefined : { total: w.state.total + 1n }, unprovenTx: { id, ttl: Date.now() + w.skew + 600_000 } } }; },
          submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
          txBytes: (f: any) => new TextEncoder().encode(JSON.stringify(f)), fromBytes: async (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)),
        } as any,
        ...extra,
      } as any);
      const press = (args: unknown = ['yes'], circuitId = 'vote', psid = 'p') => g.callTx({ contractAddress: 'c', ...(psid === '' ? {} : { privateStateId: psid }), circuitId, args } as any).then((v: any) => ({ v, e: undefined as any }), (e: any) => ({ v: undefined as any, e }));
      return { ...g, press };
    },
    entries: async () => (await w.j.list()).entries,
    ids: () => w.sent.map((s) => s.id),
    books: () => [w.chain.size, Number(w.state.total)],
  };
  return w;
}
type World = ReturnType<typeof world>;
let n = 0; const ok = (what: string) => { n++; console.log(`ok ${what}`); };
const ctx = { lang: 'en' as const, scope: 's', recover: async () => {} };

const stale = await reject(new SubmissionError({ message: 'Transaction submission failed', cause: rpc(104) }));
assert.equal((stale as any).cause, undefined); assert.equal((stale as Error).message, 'Transaction submission error'); // nothing of 1010 on its face
const copy244 = await reject(new SubmissionError({ message: 'Transaction submission failed', cause: rpc(244) }));
const usurped = await reject(new TransactionInvalidError({ message: 'Transaction is invalid' }));
const SAYS: Record<string, unknown> = { 'the wallet SDK, code 1010 inside': stale, 'the pool dropped it as invalid': usurped, 'a plain RPC error': rpc(103), 'an app that kept only the words': new Error('1010: Invalid Transaction: Custom error: 196'), 'a wrapped cause': new Error('submit failed', { cause: rpc(104) }) };
for (const e of [...Object.values(SAYS), copy244]) assert.equal(isNodeRejection(e), true);
for (const e of [await reject(Object.assign(new Error('x'), { code: 1013 })), await reject(Object.assign(new Error('banned'), { code: 1012 })), await reject(new Error('socket hang up')), new Error('request timed out after 1010 ms'), Object.assign(new Error('x'), { code: 'ECONNRESET' }), null, 'no', { cause: { cause: null } }]) assert.equal(isNodeRejection(e), false, String(e));
{ const loop: any = new Error('a'); loop.cause = loop; assert.equal(isNodeRejection(loop), false); }
ok('read off what the wallet SDK really rejects with; 1012, 1013, lost connections and loops are not a refusal');

// ---- I732: 1001, 1002, 1010, 1011, 1014 and 1015 are close codes of a WebSocket too. The number alone is no word of the node
const { default: RpcError } = await import('@polkadot/rpc-provider/coder/error'), CODES = [1001, 1002, 1010, 1011, 1014, 1015, 1016, 1018, 1019, 1020, 1021]; class CloseEvent { type = 'close'; get code() { return this.is; } get wasClean() { return false; } reason: string; is: number; constructor(is: number, reason = '') { this.is = is; this.reason = reason; } }
const CLOSED: Record<string, (n: number) => unknown> = {
  'a close event': (n) => new CloseEvent(n), 'a close event with a reason': (n) => new CloseEvent(n, 'Invalid Transaction'), 'its fields copied': (n) => ({ code: n, reason: '', wasClean: true }), 'only code and reason': (n) => ({ code: n, reason: 'going away' }), 'the number alone': (n) => ({ code: n }), 'an error with the number': (n) => Object.assign(new Error('Internal Error'), { code: n }),
  'an error with words of transport': (n) => Object.assign(new Error('WebSocket disconnected'), { code: n }), 'the number in the words': (n) => Object.assign(new Error(`connection closed: ${n}: Mandatory extension`), { code: n }), 'the words of the socket': (n) => new Error(`${n}: Missing Extension`),
  'as a cause': (n) => new Error('submit failed', { cause: new CloseEvent(n) }), 'under the tag of the SDK': (n) => bare(new CloseEvent(n)), 'under the tag of the SDK, as an error': (n) => bare(Object.assign(new Error('WebSocket is not connected'), { code: n })), 'one that calls itself RpcError': (n) => new RpcError(`${n}: disconnected from ws://node`, n),
};
for (const [what, f] of Object.entries(CLOSED)) for (const n of CODES) assert.equal(isNodeRejection(f(n)), false, `${what}, ${n}`);
for (const n of CODES) { // what the node does say
  for (const [what, e] of [['polkadot', new RpcError(`${n}: some words of the pool`, n)], ['the wallet SDK', bare(new RpcError(`${n}: x`, n))], ['run by effect', await reject(new RpcError(`${n}: x`, n))], ['the cause that the SDK reads itself', bare(Object.assign(new Error('x'), { code: n }))]] as const) assert.equal(isNodeRejection(e), true, `${what}, ${n}`);
}
for (const [n, m] of [[1001, 'Extrinsic has invalid format: Codec error'], [1002, 'Verification Error: Runtime error'], [1010, 'Invalid Transaction'], [1011, 'Unknown Transaction Validity'], [1014, 'Priority is too low: (1 vs 1)'], [1015, 'Cycle Detected'], [1016, 'Immediately Dropped']] as const) for (const e of [{ code: n, message: m }, Object.assign(new Error(`${n}: ${m}`), { code: n })]) assert.equal(isNodeRejection(e), true, m); // a JSON-RPC error as an app without polkadot has it, or a bundle that took the class its name
for (const [what, f] of Object.entries(CLOSED)) for (const code of [1001, 1011]) for (const psid of ['p', '']) {
  const w = world(), g = w.guard({ refusedSettleMs: 30_000, pollMs: 500 }); w.wallet = 'node'; w.says = () => f(code); const { e } = await g.press(['yes'], 'vote', psid), [x] = await w.entries(); assert.deepEqual([x.refused, x.refusedBy, adviceForError(e, ctx).advice.code], [undefined, undefined, 'checking'], what);
  w.wallet = 'ok'; const { e: again } = await g.press(['yes'], 'vote', psid); assert.ok(again instanceof PendingCallError || again instanceof CallNotStoredError, `${what}: ${again}`); assert.equal(new Set(w.ids()).size, 1, `${what}: no new transaction beside one that the node may have`); // (the same bytes may go again: they are in a block once)
  w.chain.add(w.ids()[0]); await g.reconcile(); assert.deepEqual([w.books(), await w.entries()], [[1, psid ? 1 : 0], []], what);
}
ok('I732: a connection that closes with one of these numbers is no refusal: the request waits for the chain, and no second transaction goes; the node, polkadot and the wallet SDK are read as before');

for (const [what, err] of Object.entries(SAYS)) for (const [args, same] of [[['yes'], true], [['no'], false]] as const) for (const where of ['the same tab', 'after a reload']) {
  const w = world(); const g = w.guard({ refusedSettleMs: 30_000, pollMs: 500 }); w.wallet = 'node'; w.says = () => err;
  const { e } = await g.press(); const x = (await w.j.get(K))!;
  assert.ok(e instanceof CallNotStoredError && !wasNotSent(e) && !wasRefused(e)); assert.deepEqual([e.outcome, e.reason, e.journal, w.sent.length], ['pending', 'node-refused', 'kept', 1]); assert.deepEqual([typeof x.refused, x.refusedBy], ['string', 'node']);
  const a = adviceForError(e, ctx); assert.deepEqual([a.advice.code, a.status, a.sendAgain], ['node-refused', 'refused', true]);
  const [row] = await g.reconcile(); assert.deepEqual([row.reason, adviceForOutcome(row.outcome, undefined, ctx, detailOf(row)).advice.code], ['refused-until-ttl', 'node-refused']); assert.equal(w.sent.length, 1, 'nothing goes by itself');
  w.wallet = 'ok'; const r = await (where === 'the same tab' ? g : w.guard({ refusedSettleMs: 30_000, pollMs: 500, reload: true })).press([...args]);
  assert.ok(r.v, String(r.e)); assert.notEqual(r.v.txId, x.txIds![0]); assert.deepEqual([w.books(), w.sent.length], [[1, 1], 2]); assert.ok(w.slept >= 29_000 && w.slept < 32_000, `held for the settling window: ${w.slept}`);
  w.skew += HOUR; assert.deepEqual((await w.guard().reconcile()).map((z) => z.outcome), ['dropped']); assert.deepEqual(await w.entries(), []);
  if (what === 'the wallet SDK, code 1010 inside') ok(`refused by the node, then ${same ? 'the same request' : 'another one'}, ${where}: a new transaction after 30 s, not 12 minutes; landed once`);
}
ok(`the same for all ${Object.keys(SAYS).length} ways it is said`);

{ // ---- it had landed after all (the wallet had sent it twice by itself): never a second time
  for (const when of [0, 9_000, 29_000]) {
    const w = world(); const g = w.guard({ refusedSettleMs: 30_000, pollMs: 500 }); w.wallet = 'node'; w.says = () => stale; await g.press(); const x = (await w.j.get(K))!; w.wallet = 'ok';
    w.onSleep = () => { if (w.slept >= when) w.chain.add(x.txIds![0]); }; if (!when) w.chain.add(x.txIds![0]);
    const { e } = await g.press(); assert.ok(e instanceof RefusedCallLandedError, String(e)); assert.deepEqual([w.books(), w.sent.length], [[1, 1], 1]);
    const a = adviceForError(e, ctx); assert.deepEqual([a.advice.code, a.sendAgain], ['refused-landed', false]);
  }
  ok('a refused one that shows on chain, at once or within the window, stops the next press: chain +1, device +1');
}
{ // ---- it shows on chain when the node refuses the copy: this very press is told it is done; 244 before the indexer shows it: waited for
  const w = world(); w.wallet = 'node'; w.says = () => { w.chain.add(w.sent.at(-1)!.id); return copy244; }; const r = await w.guard().press(); assert.ok(r.v); assert.deepEqual([w.books(), await w.entries()], [[1, 1], []]);
  const v = world(); v.wallet = 'node'; v.says = () => copy244; const { e } = await v.guard().press(); assert.deepEqual([e.outcome, e.reason, (await v.entries())[0].refused], ['pending', 'not-on-chain', undefined]); assert.equal(adviceForError(e, ctx).sendAgain, false);
  v.wallet = 'silent'; const p = await v.guard().press(['no']); assert.ok(p.e instanceof PendingCallError); assert.ok(v.ids().every((i) => i === v.ids()[0]), 'no new transaction beside one that is in a block');
  ok('244 (it is in a block already): stored when the chain shows it, waited for until then; never passed over');
}
{ // ---- the chain cannot be asked: nothing goes beside it
  const w = world(); const g = w.guard(); w.wallet = 'node'; w.up = false; const { e } = await g.press(); assert.equal(e.outcome, 'offline'); await sleep(5); { const [x] = await w.entries(); assert.deepEqual([typeof x.noResend, x.refused, x.refusedBy], ['string', undefined, 'node'], 'nobody was told "refused"'); }
  w.wallet = 'ok'; const r = await g.press(); assert.ok(r.e && w.sent.length === 1, String(r.e)); w.up = true; const q = await g.press(); assert.ok(q.v, String(q.e)); assert.deepEqual(w.books(), [1, 1]);
  ok('indexer down when it is refused, and at the next press: not sent; back again: sent once');
}
for (const how of ['late'] as const) for (const same of [true, false]) for (const reload of [true, false]) {
  // ---- nobody was told: the same bytes never go again, and the next press goes past it, of the same request too
  const w = world(); const g = w.guard({ holdUntold: true }); w.says = () => stale;
  w.wallet = 'silent'; await g.press(); w.sent[0].no(stale);
  await sleep(5); const before = w.sent.length, x = (await w.entries())[0]; assert.deepEqual([typeof x.noResend, x.refused, x.refusedBy], ['string', undefined, 'node']);
  for (let i = 0; i < 3; i++) { const [r] = await w.guard().reconcile(); assert.equal(r.reason, 'node-refused'); assert.deepEqual([adviceForOutcome(r.outcome, undefined, ctx, detailOf(r)).advice.code, w.sent.length], ['node-refused', before]); }
  w.wallet = 'ok'; const r = await (reload ? w.guard({ holdUntold: true }) : g).press(same ? ['yes'] : ['no']); assert.ok(r.v, String(r.e)); assert.notEqual(r.v.txId, x.txIds![0]); assert.deepEqual([w.books(), w.sent.length], [[1, 1], before + 1]);
  assert.equal(r.v.earlier?.reason, same ? undefined : 'refused-until-ttl'); // the same request: this press made it, nothing to press again
  // it had landed all the same, and nobody pressed: told as any request that was cut off
  const v = world(); const h = v.guard({ holdUntold: true }); v.says = () => stale; v.wallet = 'silent'; await h.press(); v.sent[0].no(stale);
  await sleep(5); v.chain.add(v.ids()[0]); assert.deepEqual((await v.guard({ holdUntold: true }).reconcile()).map((z) => [z.outcome, z.reason]), [['stored', 'landed-untold']]); assert.deepEqual(v.books(), [1, 1]);
  if (reload) ok(`refused by the node ${how}, then ${same ? 'the same request' : 'another one'}: a new transaction goes past it; one that landed all the same is stored and told`);
}
const HELD = { holdUntold: true, refusedSettleMs: 30_000, pollMs: 500 };
for (const psid of ['p', '']) for (const again of ['by itself', 'on a press'] as const) for (const reload of [true, false]) { // ---- I405 (seed 662182): the node says no to a COPY while the first one is in its pool: no new transaction until that one's time is over
  if (psid === '' && again === 'on a press') continue; // (what the wallet refused is pressed again: the same guard code)
  const first = async (w: World) => { const g = w.guard(HELD); w.says = () => stale; w.wallet = again === 'by itself' ? 'gone' : 'locked'; await g.press(['yes'], 'vote', psid); w.wallet = 'node'; if (again === 'by itself') await g.reconcile(); else assert.ok((await g.press(['yes'], 'vote', psid)).e instanceof PendingCallError); await sleep(5); w.wallet = 'ok'; return reload ? w.guard(HELD) : g; };
  const w = world(), g = await first(w), id = w.ids()[0]; assert.deepEqual(w.ids(), [id, id]); const [x] = await w.entries(); assert.deepEqual([x.refused, x.refusedBy, x.resent], [undefined, 'node', 1]);
  const [row] = await g.reconcile(); assert.deepEqual([row.reason, adviceForOutcome(row.outcome, undefined, ctx, detailOf(row)).advice.code], ['not-on-chain', 'checking']);
  for (let i = 0; i < 3; i++) { w.skew += 60_000; const { e } = await g.press(['yes'], 'vote', psid); assert.ok(e instanceof PendingCallError, `a new transaction beside one that can land: ${w.ids()}`); assert.equal(adviceForError(e, ctx).sendAgain, false); }
  assert.deepEqual([w.ids(), w.builds], [[id, id], 1]); w.chain.add(id); assert.deepEqual((await g.reconcile()).map((z) => [z.outcome, z.reason]), [['stored', 'landed-untold']]); assert.equal(w.chain.size, 1); if (psid) assert.deepEqual(w.books(), [1, 1]);
  const v = world(), h = await first(v); v.skew += HOUR; const r = await h.press(['yes'], 'vote', psid); assert.ok(r.v, String(r.e)); assert.deepEqual([v.builds, v.chain.size, v.chain.has(v.ids()[0])], [2, 1, false], 'its time is over: a new one');
  if (psid) { const y = world(), k = await first(y); const o = await k.press(['no']); assert.ok(o.v && o.v.earlier, String(o.e)); assert.equal(y.builds, 2); const [s] = await y.entries(); assert.equal(typeof s.refused, 'string'); // (another request goes past it as before; pressed again from beside, it is held as well)
    const { e } = await k.press(); assert.ok(e instanceof PendingCallError && e.settled?.reason === 'refused-until-ttl', String(e)); assert.match(adviceForError(e, ctx).advice.text, /went out once before and was refused later/); assert.equal(y.builds, 2); }
  if (reload) ok(`I405: the node refuses a copy sent ${again}${psid ? '' : ', without private state'}: the first one is waited for until its time is over; one transaction, done once`);
}
{ // ---- the refusal cannot be journaled: then it blocks as before, and never two transactions
  const w = world(); const g = w.guard(); w.wallet = 'node'; w.says = () => stale; const put = w.j.put.bind(w.j); w.j.put = async (e) => { if (e.refused) throw new Error('disk'); return put(e); };
  const { e } = await g.press(); assert.ok(e instanceof CallNotStoredError && e.reason === 'not-on-chain' && /not journal|journaling/.test(e.message), String(e)); w.wallet = 'silent'; const r = await g.press(); assert.ok(r.e); assert.ok(new Set(w.ids()).size === 1);
  ok('a refusal that cannot be journaled: the call stays an open one, no second transaction');
}
{ // ---- the runtime check
  const e = { v: 1, key: K, id: 'a', contractAddress: 'c', privateStateId: 'p', circuitId: 'v', phase: 'submitted', owner: { pid: 1, host: 'h', run: 'r' }, createdAt: 'x', updatedAt: 'x', txIds: ['ab'], ttl: new Date().toISOString(), tx: 'ff' } as unknown as JournalEntry, at = new Date().toISOString();
  assert.throws(() => checkTransition(e, { ...e, refusedBy: 'node' }), /I110/); assert.throws(() => checkTransition({ ...e, refused: at, refusedBy: 'node' }, { ...e, refused: at }), /I110/); assert.throws(() => checkTransition({ ...e, noResend: at, refusedBy: 'node' }, { ...e, refusedBy: 'node', resent: 1 }), /I110/); checkTransition(e, { ...e, refused: at, refusedBy: 'node' });
  ok('who refused is written with the refusal, stays, and ends the sends again (runtime check)');
}
console.log(`node refusal: ${n} ok`); process.exit(0);
