// I56: calls without private state (callTx without privateStateId). Was: refused ("need no guard"), so a silent wallet or a
// reload left a second press to send the same request twice. Now each request has a slot of its own: different ones go side by
// side, the same one finds its earlier call, whatever happened to the page; nothing is read from or written to the private-state
// store; the arguments are nowhere in plain text.   node test/plain.unit.ts
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { inspect } from 'node:util';
import './virtual-clock.ts';
import { FileJournalStore } from '../src/journal/file.ts';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore, CallCancelledError, CallNotStoredError, InvariantError, PendingCallError, PrivateStateIdMissingError, RefusedCallLandedError, WalletRefusedError, wasNotSent, type GuardEvent } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { keyOf, stateHash } from '../src/core/hash.ts';
import { checkDecision, checkTransition } from '../src/core/invariants.ts';
import { decide } from '../src/core/decide.ts';
import { JournalUnreadableError, isSideKey, type JournalEntry, type JournalStore } from '../src/core/types.ts';

const dir = mkdtempSync(path.join(tmpdir(), 'cg-plain-')); const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function world(j: JournalStore = new MemoryJournalStore()) {
  const w = {
    j, builds: 0, chain: new Map<string, string>(), sent: [] as string[], land: true, mode: 'ok' as 'ok' | 'silent' | 'refuse' | 'down', time: null as number | null, next: undefined as unknown, prove: null as Promise<void> | null,
    events: [] as GuardEvent[], options: [] as any[], store: 0, ids: new Map<string, string>(),
    guard(extra: Record<string, unknown> = {}, scope?: string) {
      const touched = async () => { w.store++; throw new Error('the private-state store was asked'); };
      const g = createGuardCore({
        privateStateProvider: { get: touched, set: touched, checkNetwork: touched, forContract() { w.store++; return this; } },
        midnightProvider: { submitTx: async (f: any) => {
          if (w.mode === 'refuse') throw Object.assign(new Error('no'), { type: 'DAppConnectorAPIError', code: 'Rejected' });
          w.sent.push(f.wish); if (w.land) w.chain.set(f.id, 'SucceedEntirely');
          if (w.mode === 'silent') return new Promise(() => {}); if (w.mode === 'down') throw new Error('Remote API shut down'); return f.id;
        } },
      } as any, {
        journal: w.j, liveness: nodeLiveness(), waitMs: 60, pollMs: 2, refusedSettleMs: 0, holdUntold: true, stallMs: 0, ...(scope ? { scope } : {}), onEvent: (e: GuardEvent) => { w.events.push(e); },
        chain: { genesis: async () => 'g', observe: async (ids: string[]) => { const id = ids.find((i) => w.chain.has(i)); return { time: new Date(w.time ?? Date.now()), network: 'g', found: id ? { txId: id, status: w.chain.get(id), blockHeight: 1 } : null }; } } as any,
        sdk: {
          createUnprovenCallTx: async (_p: any, x: any) => { w.options.push(x); const id = `ab${(2 + w.builds++).toString(16).padStart(4, '0')}`; w.ids.set(JSON.stringify(x.args), id); return { private: { result: 'done', nextPrivateState: w.next, unprovenTx: { id, wish: `${x.circuitId}(${x.args})`, ttl: Date.now() + 600_000 } } }; },
          submitTxAsync: async (p: any, x: any) => { await w.prove; return p.midnightProvider.submitTx(x.unprovenTx); }, inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
        } as any, ...extra,
      } as any);
      const press = (args: unknown = ['x'], circuitId = 'post', contractAddress = 'c') => g.callTx({ contractAddress, circuitId, args } as any).then((v: any) => ({ v, e: undefined as any }), (e: any) => ({ v: undefined as any, e }));
      return { ...g, press };
    },
    entries: async () => (await w.j.list()).entries,
  };
  return w;
}
let n = 0; const ok = (what: string) => { n++; console.log(`ok I56 ${what}`); };
const held = (r: any) => { assert.ok(r.e instanceof PendingCallError && !(r.e instanceof RefusedCallLandedError), String(r.e)); assert.ok(wasNotSent(r.e)); return r.e as PendingCallError; };

{ // ---- the plain press; privateStateId there but undefined is left out for the SDK; an empty one is a mistake
  const w = world(), g = w.guard();
  const a = await g.press(['x']); assert.ok(a.v, String(a.e)); assert.equal(a.v.result, 'done'); assert.equal(a.v.private.nextPrivateState, undefined); assert.equal(a.v.journal, 'removed');
  await g.callTx({ contractAddress: 'c', circuitId: 'post', args: ['y'], privateStateId: undefined } as any);
  assert.ok(w.options.every((o) => !('privateStateId' in o)));
  for (const bad of ['', null, 5]) await assert.rejects(g.callTx({ contractAddress: 'c', circuitId: 'post', privateStateId: bad } as any), (e: any) => wasNotSent(e) && /non-empty string/.test(e.message));
  const h = g.wrap({ contractAddress: 'c', compiledContract: {}, callTx: { post: () => {} } } as any); await (h.callTx as any).post('z');
  assert.throws(() => g.wrap({ contractAddress: 'c', callTx: { post: () => {} } } as any, { privateStateId: '' }), /non-empty/);
  assert.deepEqual(w.sent, ['post(x)', 'post(y)', 'post(z)']); assert.deepEqual([(await w.entries()).length, w.store], [0, 0]);
  ok('a call without privateStateId goes, leaves nothing in the journal, and never touches the private-state store; an empty id is refused');
}
{ // ---- side by side: different requests, circuits, contracts, accounts; the same one is refused while it runs
  const w = world(); let go!: () => void; w.prove = new Promise((r) => { go = r; }); const g = w.guard(), g2 = w.guard({}, 'other');
  const all = [g.press(['x']), g.press(['y']), g.press(['x'], 'like'), g.press(['x'], 'post', 'd'), g2.press(['x'])];
  for (let i = 0; (await w.entries()).filter((e) => e.phase === 'built').length < 5; i++) { assert.ok(i < 500, 'five are not built side by side'); await sleep(2); }
  held(await g.press(['x'])); held(await w.guard().press(['x'], 'post', 'C'.toLowerCase())); held(await g.press(['x'], 'post', 'C'));
  const keys = (await w.entries()).map((e) => e.key); assert.equal(new Set(keys).size, 5); assert.ok(keys.every((k) => /^[0-9a-f]{64}$/.test(k)));
  go(); for (const r of await Promise.all(all)) assert.ok(r.v, String(r.e)); assert.equal(w.sent.length, 5); ok('five different requests are built side by side, the same one is refused while it runs (also with the address in capitals)');
}
{ // ---- cut off (silent wallet, broken connection), landed: held once and only for the same request, also after a reload; then a wanted second goes
  for (const mode of ['silent', 'down'] as const) for (const settled of [false, true]) {
    const w = world(); w.mode = mode; w.land = false; const first = await w.guard().press(['x']); assert.ok(first.e instanceof CallNotStoredError, String(first.e)); assert.equal(first.e.outcome, 'pending');
    w.mode = 'ok'; w.land = true; const y = await w.guard().press(['y']); assert.ok(y.v, String(y.e)); assert.equal(y.v.earlier, undefined, 'another request has nothing to do with it');
    held(await w.guard().press(['x'])); // still open: not sent
    w.chain.set(w.ids.get('["x"]')!, 'SucceedEntirely');
    const g = w.guard(); if (settled) { const [r] = await g.reconcile(); assert.deepEqual([r.outcome, r.reason, r.journal], ['stored', 'landed-untold', 'kept']); assert.deepEqual(g.circuitResult(r), { known: true, value: 'done' }); assert.ok((await g.press(['y'])).v); }
    const h = held(await w.guard().press(['x'])); assert.equal(h.settled!.outcome, 'stored'); assert.equal(h.settled!.sameRequest, true); assert.ok(!/private state is saved/.test(h.message));
    assert.equal(w.sent.filter((s) => s === 'post(x)').length, 1); assert.ok((await w.guard().press(['x'])).v); assert.equal(w.sent.filter((s) => s === 'post(x)').length, 2); assert.deepEqual([(await w.entries()).length, w.store], [0, 0]);
  }
  ok('cut off and landed: the same request is held once (after a reload, settled before or not), others go on, and a second one that is wanted goes');
}
{ // ---- not landed: open until chain time passes TTL + margin, then the press goes; acknowledge() ends a marker
  const w = world(); w.mode = 'down'; w.land = false; await w.guard().press(['x']); w.mode = 'ok'; w.land = true;
  held(await w.guard().press(['x'])); w.time = Date.now() + 3_600_000; const [r] = await w.guard().reconcile(); assert.deepEqual([r.outcome, r.reason], ['dropped', 'expired']); assert.equal((await w.entries()).length, 0);
  w.time = null; w.mode = 'down'; w.land = false; await w.guard().press(['x']); w.chain.set(w.ids.get('["x"]')!, 'SucceedEntirely'); const g = w.guard(); const m = (await g.reconcile())[0]; assert.equal(m.reason, 'landed-untold'); await g.acknowledge(m.key, { id: m.entry!.id }); assert.equal((await w.entries()).length, 0);
  ok('one that never lands goes after its TTL + margin; acknowledge() ends the marker of one that did');
}
{ // ---- refused by the wallet: another press of it goes past; the refused one landing after that is told (nothing to decide)
  const w = world(); w.mode = 'refuse'; const a = await w.guard().press(['x']); assert.ok(a.e instanceof WalletRefusedError); const id = w.ids.get('["x"]')!;
  w.mode = 'ok'; assert.ok((await w.guard().press(['y'])).v); assert.ok((await w.guard().press(['x'])).v);
  const aside = (await w.entries())[0]; assert.ok(isSideKey(aside.key) && aside.passedBy); w.chain.set(id, 'SucceedEntirely');
  const g = w.guard(); const [r] = await g.reconcile(); assert.deepEqual([r.outcome, r.reason, r.journal, !!r.entry!.passedBy], ['stored', 'refused-landed', 'kept', true]);
  const next = await w.guard().press(['x']); assert.ok(next.e instanceof RefusedCallLandedError, String(next.e)); assert.equal((await w.entries()).length, 0); assert.equal(w.store, 0);
  // the later call was cut off too (passedRefused): it landed, and that is all
  w.mode = 'refuse'; await w.guard().press(['z']); w.mode = 'down'; w.land = false; await w.guard().press(['z']); w.chain.set(w.ids.get('["z"]')!, 'SucceedEntirely'); const rs = await w.guard().reconcile(); assert.deepEqual(rs.map((x) => x.outcome).sort(), ['pending', 'stored']);
  ok('a refused one that lands after the same request went again is told as landed, never as a conflict');
}
{ // ---- landed partly: a person; only 'drop' applies
  const w = world(); w.mode = 'down'; w.land = false; await w.guard().press(['x']); w.chain.set(w.ids.get('["x"]')!, 'FailFallible'); w.mode = 'ok';
  const g = w.guard(); const [r] = await g.reconcile(); assert.equal(r.outcome, 'undecidable'); held(await g.press(['x'])); w.land = true; assert.ok((await g.press(['y'])).v);
  const seen = { id: r.entry!.id, storedHash: r.storedHash! }; for (const act of ['store', { set: 1n }] as const) await assert.rejects(g.resolve(r.key, act as any, seen), /no private state/);
  await g.resolve(r.key, 'drop', seen); assert.deepEqual([(await w.entries()).length, w.store], [0, 0]); ok("landed partly: only this request waits for a person, resolve('drop') ends it, nothing can be stored");
}
{ // ---- cancel() of one leaves the others; a private state without an id stops the call before it is sent
  const w = world(); w.prove = new Promise(() => {}); const g = w.guard(); const x = g.press(['x']), y = g.press(['y']);
  for (let i = 0; (await w.entries()).filter((e) => e.phase === 'built').length < 2; i++) { assert.ok(i < 500); await sleep(2); }
  const e0 = (await w.entries())[0]; assert.equal((await g.cancel(e0.key, { id: e0.id })).cancelled, true); assert.ok((await Promise.race([x, y])).e instanceof CallCancelledError); assert.equal((await w.entries()).length, 1);
  w.prove = null; const v = world(); v.next = { secret: 1n }; const p = await v.guard().press(); assert.ok(p.e instanceof PrivateStateIdMissingError && wasNotSent(p.e)); assert.deepEqual([v.sent.length, (await v.entries()).length], [0, 0]);
  v.next = null; assert.ok((await v.guard().press()).v); ok('cancel() stops one of two; a circuit that makes a private state without privateStateId is not sent');
}
{ // ---- on disk: the arguments are nowhere, not even guessable; same name after a restart and in another Unicode form; another password blocks
  const d = path.join(dir, 'a'), pw = '비밀번호가 여기 있어요 é'; const w = world(new FileJournalStore(d, pw)); w.mode = 'down'; w.land = false; const r = await w.guard().press(['SECRET-ARG-4711']);
  const key = r.e.entry.key; for (const f of readdirSync(d, { recursive: true, withFileTypes: true })) if (f.isFile()) assert.ok(!readFileSync(path.join(f.parentPath, f.name), 'utf8').includes('SECRET-ARG'));
  assert.ok(!inspect([w.events, r.e, await w.guard().pending()], { depth: 9 }).includes('SECRET-ARG')); assert.notEqual(key, keyOf('c', '')); 
  const other = world(new FileJournalStore(path.join(dir, 'b'), pw)); other.mode = 'down'; other.land = false; assert.notEqual((await other.guard().press(['SECRET-ARG-4711'])).e.entry.key, key, 'another journal gives another name');
  w.mode = 'ok'; for (const form of ['NFC', 'NFD']) { w.j = new FileJournalStore(d, pw.normalize(form)); held(await w.guard().press(['SECRET-ARG-4711'])); }
  w.j = new FileJournalStore(d, 'quite another password'); const p = await w.guard().press(['SECRET-ARG-4711']); assert.ok(p.e instanceof JournalUnreadableError && wasNotSent(p.e), String(p.e)); assert.equal(w.sent.length, 1);
  ok('the arguments are in no file, event or error; the name is the same after a restart; an unreadable journal sends nothing');
}
{ // ---- arguments that cannot be told apart, or a journal without tag(): one slot per circuit, just as safe
  class Odd { v = 1; } const w = world(); w.mode = 'down'; w.land = false; await w.guard().press([new Odd()]); held(await w.guard().press([new Odd()])); w.mode = 'ok'; w.land = true; assert.ok((await w.guard().press(['x'])).v);
  const m = new MemoryJournalStore(); const bare = new Proxy(m, { get: (t: any, k) => (k === 'tag' ? undefined : typeof t[k] === 'function' ? t[k].bind(t) : t[k]) }) as JournalStore;
  const v = world(bare); v.mode = 'down'; v.land = false; await v.guard().press(['x']); v.mode = 'ok'; v.land = true; held(await v.guard().press(['y'])); // (while the first is open: a plain hash of the arguments as the name could be guessed)
  v.chain.set(v.ids.get('["x"]')!, 'SucceedEntirely'); assert.ok((await v.guard().press(['y'])).v, 'another request goes past a landed one'); held(await v.guard().press(['x'])); assert.ok((await v.guard().press(['x'])).v);
  assert.deepEqual(v.sent, ['post(x)', 'post(y)', 'post(x)']); const odd = world(new Proxy(m, { get: (t: any, k) => (k === 'tag' ? async () => 'short' : typeof t[k] === 'function' ? t[k].bind(t) : t[k]) }) as JournalStore); assert.ok(wasNotSent((await odd.guard().press(['x'])).e)); assert.equal(odd.sent.length, 0);
  ok('without a name per request there is one slot per circuit: the same request is still held once');
}
{ // ---- scope: one made without scope is found by a guard that has one now; open(): the same slot as callTx
  const w = world(); w.mode = 'down'; w.land = false; await w.guard().press(['x']); w.mode = 'ok'; w.land = true; const s = w.guard({}, 'me'); held(await s.press(['x'])); assert.ok((await s.press(['y'])).v);
  const v = world(), g = v.guard(); const spec = { contractAddress: 'c', circuitId: 'post', args: ['x'], txIds: ['ab01'], ttl: Date.now() + 600_000 };
  const o = await g.open(spec); assert.equal(o.opened, true); held(await g.press(['x'])); assert.ok((await g.press(['y'])).v); v.chain.set('ab01', 'SucceedEntirely'); assert.equal((await g.reconcile())[0].outcome, 'stored');
  await assert.rejects(g.open({ ...spec, args: ['q'], nextPrivateState: { a: 1n } }), PrivateStateIdMissingError); assert.equal((await g.open({ ...spec, args: ['s'], txIds: ['ab05'], phase: 'submitted' })).opened, true); assert.equal(v.store, 0);
  ok('a request made before scope was passed is found; open() without privateStateId takes the same slot as callTx');
}
{ // ---- I200: brought here by a backup: the device that made it names slots in another way, so it moves into its own slot when that request is pressed
  const PAST = () => new Date(Date.now() - 60_000).toISOString();
  /** One request (or several of them) of another device, as its journal has it, and a journal of this device that took it over. */
  const over = async (mode: 'down' | 'refuse', o: { twice?: true; own?: true } = {}) => {
    const a = world(); a.mode = mode; a.land = false; const r = await a.guard().press(['x']); assert.ok(r.e); if (o.twice) { a.mode = 'down'; await a.guard().press(['x']); }
    const b = world(); b.chain = a.chain; b.builds = 40; if (o.own) { b.mode = 'down'; b.land = false; await b.guard().press(['x']); b.mode = 'ok'; b.land = true; }
    const theirs = (await a.entries()).sort((x, y) => Number(isSideKey(y.key)) - Number(isSideKey(x.key))); assert.ok(theirs.length);
    const take = async (g = b.guard()) => { for (const e of theirs) { const x = await g.open({ slot: e.slot ?? e.key, id: e.id, contractAddress: e.contractAddress, circuitId: e.circuitId, txIds: e.txIds!, ttl: e.ttl!, req: e.req!, phase: 'submitted', createdAt: PAST(), ...(e.refused ? { refused: e.refused } : {}), ...(e.slot ? { aside: e.passedBy ? { passedBy: e.passedBy } : {} } : {}), ...(e.passedRefused ? { passedRefused: e.passedRefused } : {}) }); assert.equal(x.key, e.key, 'under the name it had'); } };
    await take(); return { a, b, theirs, take };
  };
  { // open: holds that request, and only that one; landed: told once
    const { a, b, theirs: [e], take } = await over('down'); assert.ok((await b.guard().press(['y'])).v); assert.deepEqual((await b.entries()).map((x) => x.key), [e.key], 'another request leaves it where it is');
    held(await b.guard().press(['x'])); const [m] = await b.entries(); assert.equal(m.id, e.id); assert.notEqual(m.key, e.key, 'it has its own place now'); await take().catch(() => {}); // (the same file once more, by a caller that does not look first)
    a.chain.set(e.txIds![0], 'SucceedEntirely'); const r = held(await b.guard().press(['x'])); assert.equal(r.settled?.outcome, 'stored'); assert.equal(b.sent.length, 1); for (let i = 0; (await b.entries()).length; i++) { assert.ok(i < 2); held(await b.guard().press(['x'])); } assert.ok((await b.guard().press(['x'])).v); assert.deepEqual(b.sent, ['post(y)', 'post(x)']);
  }
  { // a page that died between the two writes: two copies of one call; and two presses at the same moment
    const { b, theirs: [e] } = await over('down'); const cut = b.j.remove.bind(b.j); (b.j as any).remove = async () => { throw new Error('killed'); }; assert.ok((await b.guard().press(['x'])).e); (b.j as any).remove = cut; assert.equal((await b.entries()).length, 2);
    const two = await Promise.all([b.guard().press(['x']), b.guard().press(['x'])]); two.forEach(held); assert.deepEqual((await b.entries()).map((x) => x.id), [e.id]); assert.equal(b.sent.length, 0);
  }
  { // this device had made the same request itself: a press never goes beside the one that waits, whichever ends first
    const { b, theirs: [e] } = await over('down', { own: true }), own = (await b.entries()).find((x) => x.id !== e.id)!; b.sent.length = 0;
    held(await b.guard().press(['x'])); await b.j.put({ ...own, ttl: new Date(Date.now() - 1_000).toISOString() }); // its own can never land any more, and this press finds that out
    const r = held(await b.guard({ ttlMarginMs: 0 }).press(['x'])); assert.equal(r.entry.id, e.id); assert.equal(b.sent.length, 0, 'the other one can still land'); held(await b.guard().press(['x'])); b.chain.set(e.txIds![0], 'SucceedEntirely'); held(await b.guard().press(['x']));
  }
  { // refused by the wallet there, and gone past there: the marks come along, and a landing of it is told
    const { b, theirs } = await over('refuse', { twice: true }); assert.deepEqual(theirs.map((e) => isSideKey(e.key)), [true, false]); held(await b.guard().press(['x'])); const es = await b.entries(); assert.equal(es.length, 2); assert.equal(new Set(es.map((e) => e.slot ?? e.key)).size, 1); assert.equal(es.find((e) => e.slot)!.id, theirs[0].id);
    const c = await over('refuse'); c.b.chain.set(c.theirs[0].txIds![0], 'SucceedEntirely'); const r = await c.b.guard().press(['x']); assert.ok(r.e instanceof RefusedCallLandedError, String(r.e)); assert.equal(c.b.sent.length, 0);
  }
  { // slot: only for what it is for
    const g = world().guard(), spec = { slot: 'ab'.repeat(32), id: 'i', contractAddress: 'c', circuitId: 'post', txIds: ['ab01'], ttl: Date.now() + 600_000, phase: 'submitted' as const };
    for (const no of [{ id: undefined }, { phase: 'submitting' as const }, { args: ['x'] }, { slot: 'x' }, { privateStateId: 'p', nextPrivateState: 1n, prevHash: 'h' }]) await assert.rejects(g.open({ ...spec, ...no } as any), (e: any) => wasNotSent(e) && /slot/.test(e.message));
  }
  ok('I200 a request that came with a backup: held once and settled as if it was made here, with the refused ones beside it; also after a cut between the two writes, two presses at once, and beside one of its own');
}
{ // ---- the rules themselves
  const e: JournalEntry = { key: 'k', id: 'i', contractAddress: 'c', privateStateId: '', circuitId: 'x', phase: 'submitted', owner: { pid: 1, host: 'h', run: 'r' }, txIds: ['ab'], ttl: new Date(1e12).toISOString(), prevHash: stateHash(undefined), nextHash: stateHash(undefined), createdAt: '', updatedAt: '' };
  const bad = (f: () => void, id: string) => assert.throws(f, (x: any) => x instanceof InvariantError && x.id === id);
  bad(() => checkTransition(e, { ...e, nextPrivateState: 1n }), 'I56'); bad(() => checkTransition(e, { ...e, privateStateId: 'p' }), 'I56');
  const o = { pre: false as const, storedHash: stateHash(undefined), chain: { ok: true as const, answer: { time: new Date(1e12), found: { txId: 'ab', status: 'SucceedEntirely' } } } } as any;
  bad(() => checkDecision(e, o, { outcome: 'stored', action: 'save', detail: '' }, 0), 'I56');
  for (const m of [{}, { passedBy: 'z', refused: 't' }, { passedRefused: ['z'] }]) { const d = decide({ ...e, ...m }, o, 0); assert.deepEqual([d.outcome, d.action], ['stored', 'delete']); checkDecision({ ...e, ...m }, o, d, 0); }
  ok('an entry without private state never gets one and is never saved');
}
rmSync(dir, { recursive: true, force: true }); console.log(`${n} sections`);
