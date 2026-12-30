// coinCheck (Node), I527-I529: where its list is, what it says when the list cannot be looked at, and that a coin is another call's only when this one's transaction can no longer land.
//   node test/inflight.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { CoinConflictError, createGuardCore, NotSentError, PendingCallError, WalletRefusedError, wasNotSent } from '../src/guard.ts';
import { InflightRegistry } from '../src/index.ts';
import { onlyBalances } from '../src/providers.ts';
import { keyOf } from '../src/core/hash.ts';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { nodeLiveness, thisOwner } from '../src/lock/owner.ts';
import { tempDir } from './tmp.ts';

const MIN = 60_000, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), only = process.argv[2]; const red: string[] = []; let n = 0;
async function part(name: string, fn: () => Promise<void>) {
  if (only !== undefined && !name.includes(only)) return;
  try { await fn(); n++; console.log(`ok ${name}`); } catch (e) { red.push(name); console.log(`not ok ${name}\n   ${String((e as Error)?.message ?? e).split('\n').slice(0, 10).join('\n   ')}`); }
}
const rec = (label: string, coin: string, x: Record<string, unknown> = {}) => ({ label, pid: 1, at: Date.now(), ttl: Date.now() + 10 * MIN, zswap: [coin], dust: [] as string[], ...x });
/** The clock of the device is set by so much while fn runs (the monotonic one goes on). */
const clockSet = async <T>(by: number, fn: () => Promise<T>): Promise<T> => { const D = globalThis.Date, now = () => D.now() + by; globalThis.Date = new Proxy(D, { construct: (T0, a) => Reflect.construct(T0, a.length ? a : [now()]), get: (T0, k) => (k === 'now' ? now : Reflect.get(T0, k)) }); try { assert.ok(Math.abs(Date.now() - D.now() - by) < 1_000); return await fn(); } finally { globalThis.Date = D; } };
const labels = (f: string): string[] => JSON.parse(fs.readFileSync(f, 'utf8')).map((e: any) => e?.label);
const err = (p: Promise<unknown>) => p.then((v) => { throw new Error(`no error: ${JSON.stringify(v)}`); }, (e) => e);
/** Not sent, and the person who reads it knows which file, and both ways out. */
const says = (e: any, file: string) => { assert.ok(e instanceof NotSentError && wasNotSent(e), String(e)); for (const x of [file, 'coinCheck', 'delete that file', 'CALL_GUARD_INFLIGHT']) assert.ok(e.message.includes(x), `"${x}" is not in: ${e.message}`); };
const as = async <T>(o: { home?: string; uid?: number; env?: string }, fn: () => Promise<T>): Promise<T> => {
  const info = os.userInfo, uid = process.getuid, env = process.env.CALL_GUARD_INFLIGHT;
  if (o.home !== undefined) (os as any).userInfo = () => ({ ...info(), homedir: o.home }); if (o.uid !== undefined) process.getuid = () => o.uid!; if (o.env === undefined) delete process.env.CALL_GUARD_INFLIGHT; else process.env.CALL_GUARD_INFLIGHT = o.env; syncBuiltinESMExports();
  try { return await fn(); } finally { os.userInfo = info; process.getuid = uid; if (env === undefined) delete process.env.CALL_GUARD_INFLIGHT; else process.env.CALL_GUARD_INFLIGHT = env; syncBuiltinESMExports(); }
};

// ---- I527: the place
await part('I527 the list is in the home folder of the OS user, where nobody else can write, and every process of theirs finds the same one', async () => {
  const home = tempDir('coins-home-'), f = path.join(home, '.midnight-call-guard', 'coins-in-use.json'), was = process.umask(0);
  try { await as({ home }, async () => { assert.deepEqual(await new InflightRegistry().claim(rec('a', 'c')), []); assert.equal((await new InflightRegistry().claim(rec('b', 'c')))[0].other.label, 'a'); }); } finally { process.umask(was); }
  assert.deepEqual(labels(f), ['a']); if (process.getuid) assert.deepEqual([fs.statSync(path.dirname(f)).mode & 0o777, fs.statSync(f).mode & 0o777], [0o700, 0o600]);
});
if (process.getuid) await part('I527 a folder another user planted, or one others can write in: said, never used', async () => {
  const home = tempDir('coins-home-'), dir = path.join(home, '.midnight-call-guard'), f = path.join(dir, 'coins-in-use.json'); fs.mkdirSync(dir, { mode: 0o700 });
  says(await err(as({ home, uid: process.getuid!() + 1 }, () => new InflightRegistry().claim(rec('a', 'c')))), f); fs.chmodSync(dir, 0o777); says(await err(as({ home }, () => new InflightRegistry().claim(rec('a', 'c')))), f); assert.deepEqual(fs.readdirSync(dir), []);
});
await part('I527 no home to write in, and the way out: CALL_GUARD_INFLIGHT, a full path', async () => {
  const dir = tempDir('coins-home-'), home = path.join(dir, 'a-file'), f = path.join(dir, 'mine.json'); fs.writeFileSync(home, '');
  says(await err(as({ home }, () => new InflightRegistry().claim(rec('a', 'c')))), home); assert.deepEqual(await as({ home, env: f }, () => new InflightRegistry().claim(rec('a', 'c'))), []); assert.deepEqual(labels(f), ['a']);
  const e = await err(as({ home, env: 'coins.json' }, () => new InflightRegistry().claim(rec('a', 'c')))); says(e, 'coins.json'); assert.match(e.message, /full path/);
});
if (process.getuid?.() === 0) await part('I527 two OS users of one machine, each with a home of their own: both can claim', async () => {
  const top = tempDir('coins-users-'); fs.chmodSync(top, 0o755);
  for (const uid of [0, 65534]) {
    const home = path.join(top, String(uid)); fs.mkdirSync(home); fs.chownSync(home, uid, uid);
    const f = path.join(home, '.midnight-call-guard'); await as({ home }, async () => { const eu = process.geteuid!(); process.seteuid!(uid); try { await as({ home, uid }, () => new InflightRegistry().claim(rec(`u${uid}`, 'c'))); } finally { process.seteuid!(eu); } });
    assert.equal(fs.statSync(f).uid, uid); assert.deepEqual(labels(path.join(f, 'coins-in-use.json')), [`u${uid}`]);
  }
});

// ---- I527: what is in it. Each row: a text of the file, and whether a call may go
const now = Date.now(), far = now + 60 * MIN, good = { label: 'old', pid: 1, at: now, ttl: far, zswap: ['x'], dust: [] };
for (const [what, text, goes] of [
  ['no JSON', 'half a li', false], ['nothing', '', false], ['no list', '{"v":2,"coins":[]}', false], ['null', '[null]', false], ['a word', '["x"]', false], ['no coins', JSON.stringify([{ label: 'other', ttl: 9e15 }]), false],
  ['coins of another kind', JSON.stringify([{ ...good, dust: [1] }]), false], ['no time', JSON.stringify([{ ...good, ttl: undefined }]), false], ['a time in seconds', JSON.stringify([{ label: 'other', ttl: Math.round(far / 1000) }]), false],
  ['one of another version whose time is over', JSON.stringify([{ label: 'other', ttl: now - 1 }]), true], ['one with more in it than this version knows', JSON.stringify([{ ...good, network: 'n' }]), true], ['an empty list', '[]', true],
] as [string, string, boolean][]) await part(`I527 the file holds ${what}: ${goes ? 'the call goes' : 'not sent, and it says which file and what to do'}`, async () => {
  const f = path.join(tempDir('coins-'), 'coins.json'); fs.writeFileSync(f, text); const r = new InflightRegistry(f);
  if (goes) { assert.deepEqual(await r.claim(rec('a', 'c')), []); assert.ok(labels(f).includes('a')); return; }
  says(await err(r.claim(rec('a', 'c'))), f); assert.equal(fs.readFileSync(f, 'utf8'), text, 'written over'); await r.release('a').catch(() => {}); assert.equal(fs.readFileSync(f, 'utf8'), text, 'written over'); fs.rmSync(f); assert.deepEqual(await r.claim(rec('a', 'c')), [], 'the way out it names');
});
await part('I527 beside a record nobody can read, a coin that is surely in use is still said as that', async () => {
  const f = path.join(tempDir('coins-'), 'coins.json'); fs.writeFileSync(f, JSON.stringify([null, good])); assert.equal((await new InflightRegistry(f).claim(rec('a', 'x')))[0].other.label, 'old');
});

// ---- I528, I529: the list itself
await part('I528 the same call once more: no conflict with itself, what it held it still holds, until the later of the two times, also when another call has one of its coins', async () => {
  const f = path.join(tempDir('coins-'), 'coins.json'), r = new InflightRegistry(f), t = Date.now(); await r.claim(rec('a', 'c1')); await r.claim(rec('b', 'c2'));
  assert.deepEqual(await r.claim(rec('a', 'c1', { zswap: ['c1', 'c3'], ttl: t + 5 * MIN })), [], 'a conflict with itself'); assert.deepEqual(labels(f).sort(), ['a', 'b']); assert.equal((await r.claim(rec('z', 'c1', { at: t + 9 * MIN })))[0]?.other.label, 'a'); assert.equal((await r.claim(rec('z', 'c3')))[0]?.other.label, 'a');
  assert.equal((await r.claim(rec('a', 'c2', { ttl: t + 20 * MIN })))[0].other.label, 'b'); assert.equal((await r.claim(rec('z', 'c1', { at: t + 19 * MIN })))[0]?.other.label, 'a', 'its later time was lost'); await r.release('a'); assert.deepEqual(await r.claim(rec('z', 'c1')), []);
});
await part('I529 the clock of the device is set forward by a day: no coin is free by that, and one call that ends takes no other with it', async () => {
  const f = path.join(tempDir('coins-'), 'coins.json'), r = new InflightRegistry(f), t = Date.now(); await r.claim(rec('a', 'c')); await r.claim(rec('b', 'd'));
  await clockSet(1440 * MIN, async () => { await r.release('b'); assert.deepEqual(labels(f), ['a']); assert.equal((await r.claim(rec('z', 'c', { at: t + MIN })))[0]?.other.label, 'a'); });
  assert.deepEqual(await r.claim(rec('z', 'c', { at: t + 11 * MIN })), [], 'held for ever');
});
await part('I529 the clock is set back by a day while another machine\'s lock is there: waited for its half minute, not for a day; and a lock that is at work is not broken by a clock set forward', async () => {
  const f = path.join(tempDir('coins-'), 'coins.json'), lock = (o: object) => fs.writeFileSync(`${f}.lock`, JSON.stringify({ ...thisOwner(), at: Date.now(), n: 'a-name-of-its-own', ...o }));
  lock({ host: 'another' }); const t = performance.now(); await clockSet(-1440 * MIN, () => Promise.race([new InflightRegistry(f).claim(rec('a', 'c')), sleep(3 * MIN).then(() => { throw new Error('it still waits'); })])); assert.ok(performance.now() - t < 40_000);
  lock({}); let over = false; await clockSet(1440 * MIN, async () => { const p = new InflightRegistry(f).claim(rec('b', 'd')).then(() => { over = true; }); await sleep(5_000); assert.equal(over, false, 'broken while it was at work'); fs.rmSync(`${f}.lock`); await p; });
});

// ---- the calls
const no = () => Object.assign(new Error('User rejected the transaction'), { type: 'DAppConnectorAPIError', code: 'Rejected' });
let worlds = 0, asks = 0;
function world(o: { payer?: (tx: any) => Promise<any>; file?: string } = {}) {
  const C = `c${worlds++}`, file = o.file ?? path.join(tempDir('coins-w-'), 'coins.json');
  const w = { C, K: keyOf(C, 'p'), file, j: new MemoryJournalStore(), state: { total: 0n } as any, coin: 'c0', sent: [] as any[], chain: new Set<string>(), builds: 0, submit: async (f: any): Promise<string> => f.id, chainTime: () => Date.now(), clock: undefined as any,
    at: [] as number[], left: () => (fs.existsSync(file) ? labels(file) : []),
    reader() { const chainOf = () => ({ time: new Date(w.chainTime()), network: 'g', origin: { hash: 'b1', time: new Date(0) }, height: 41 }); return { genesis: async () => 'g', identity: async () => chainOf(), observe: async (ids: string[]) => { const id = ids.find((i) => w.chain.has(i)); return { ...chainOf(), found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 3 } : null }; } }; },
    guard(extra: Record<string, unknown> = {}) {
      const pay = o.payer ?? (async (t: any) => t), its = { sdk: { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { total: w.state.total + 1n }, unprovenTx: { id: `ab${(16 + w.builds++).toString(16)}`, ttl: Date.now() + 10 * MIN, coin: w.coin } } }), submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(await p.walletProvider.balanceTx(x.unprovenTx)),
          inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [f.coin], dust: f.dust ? [f.dust] : [] }), txBytes: (f: any) => new TextEncoder().encode(JSON.stringify(f)), fromBytes: async (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)) } as any };
      const g = createGuardCore({ privateStateProvider: { get: async () => structuredClone(w.state), set: async (_k: string, x: any) => { w.state = structuredClone(x); } }, walletProvider: { balanceTx: o.payer ? pay : onlyBalances(pay as any) }, midnightProvider: { submitTx: async (f: any) => { w.sent.push(f); w.at.push(Date.now()); return w.submit(f); } } } as any, {
        journal: w.j, liveness: nodeLiveness(), waitMs: 20_000, pollMs: 1_000, refusedSettleMs: 0, coinCheck: new InflightRegistry(file),
        chain: w.reader(), sdk: its.sdk, ...extra } as any);
      return { ...g, its, press: (x: Record<string, unknown> = {}) => g.callTx({ contractAddress: C, privateStateId: 'p', circuitId: 'pay', args: [1n], ...x } as any).then((v: any) => ({ v, e: undefined as any }), (e: any) => ({ v: undefined as any, e })) };
    } };
  return w;
}
const other = (w: ReturnType<typeof world>, coin: string, x: Record<string, unknown> = {}) => new InflightRegistry(w.file).claim(rec('other', coin, x));

await part('I527 a call with a list that cannot be read: not sent, nothing of it left, and it says what to do; the next one goes when that is done', async () => {
  const w = world(), g = w.guard(); fs.writeFileSync(w.file, JSON.stringify([{ label: 'other', ttl: 9e15 }])); const { e } = await g.press(); says(e, w.file); assert.equal(w.sent.length, 0); assert.equal((await w.j.list()).entries.length, 0);
  fs.rmSync(w.file); w.submit = async (f) => { w.chain.add(f.id); return f.id; }; assert.equal((await g.press()).v?.status, 'SucceedEntirely'); assert.deepEqual(w.left(), []);
});
await part('I528 it came back paid: its coins and the coins of whoever paid are held, and nobody gets them in between', async () => {
  let w!: ReturnType<typeof world>; const seen: string[][] = []; w = world({ payer: async (t) => { seen.push(w.left()); return { ...t, dust: 'd1', ttl: t.ttl + 5 * MIN }; } }); const g = w.guard(); const { e } = await g.press(); assert.equal(e?.outcome, 'pending'); assert.equal(seen[0].length, 1, 'claimed before whoever pays was asked');
  assert.equal(w.left().length, 1); assert.equal((await other(w, 'c0')).length, 1); assert.equal((await other(w, '-', { dust: ['d1'], at: Date.now() + 12 * MIN })).length, 1, 'the time whoever paid gave it');
});
await part('I528 it came back paid with a coin another call has: not submitted, and not "not sent"; what it holds it holds on, and the later time is in the journal: it may be on its way', async () => {
  let w!: ReturnType<typeof world>, was = 0; w = world({ payer: async (t) => { was = t.ttl; await other(w, '-', { dust: ['d1'] }); return { ...t, dust: 'd1', ttl: t.ttl + 5 * MIN }; } }); const g = w.guard(); const { e } = await g.press();
  assert.equal(w.sent.length, 0); assert.ok(!wasNotSent(e) && e.outcome === 'pending', String(e)); assert.ok(e.cause?.cause instanceof CoinConflictError || e.cause instanceof CoinConflictError, String(e.cause)); const x = await w.j.get(w.K); assert.equal(Date.parse(x!.ttl!), was + 5 * MIN, 'the journal lets it go too early');
  assert.equal(w.left().length, 2); assert.equal((await new InflightRegistry(w.file).claim(rec('z', 'c0', { at: was + MIN }))).length, 1, 'given free while it can land'); w.chain.add(x!.txIds![0]); assert.equal((await g.reconcile())[0].outcome, 'stored'); assert.deepEqual(w.left(), ['other']);
});
await part('I528 its entry was written as going and could not be read back: it can still go, so its coin is held', async () => {
  const w = world(), j = w.j, get = j.get.bind(j); let bad = false; const put = j.put.bind(j); j.put = async (e: any) => { await put(e); if (e.phase === 'submitting') bad = true; }; j.get = async (k: string) => { if (bad) { bad = false; throw new Error('EIO: read'); } return get(k); };
  const { e } = await w.guard().press(); assert.ok(e, 'no error'); const x = await get(w.K); assert.equal(x?.phase, 'submitting', String(e)); assert.equal(w.left().length, 1, 'free while its entry can be sent on');
});
await part('I528 refused, then pressed again: the same bytes go once more, and its coin is its own again; not when another call has it by now', async () => {
  const w = world(), g = w.guard({ refusedSettleMs: 30_000 }); w.submit = async () => { throw no(); }; assert.ok(!wasNotSent((await g.press()).e)); assert.deepEqual(w.left(), [], 'the wallet has it back');
  w.submit = async (f) => f.id; const p = g.press(); await sleep(5_000); assert.equal(w.sent.length, 2); assert.equal(w.sent[1].id, w.sent[0].id, 'the same transaction'); assert.equal(w.left().length, 1, 'it can land, and its coin is free'); assert.equal((await other(w, 'c0')).length, 1); await p;
  const v = world(), h = v.guard({ refusedSettleMs: 30_000 }); v.submit = async () => { throw no(); }; await h.press(); await other(v, 'c0'); v.submit = async (f) => f.id; const { e } = await h.press(); assert.ok(e instanceof PendingCallError && (e as any).cause instanceof CoinConflictError, String(e)); assert.equal(v.sent.length, 1);
});
/** A request that the wallet said it refused; then the same press, with whatever `o` makes of the guard and the world. The wallet picks another coin for what is made anew. */
async function refusedThen(o: { first?: Record<string, unknown>; next?: Record<string, unknown>; press?: Record<string, unknown>; /** The second press, where it is another one. */ again?: Record<string, unknown>; between?: (w: ReturnType<typeof world>, g: any) => Promise<void> | void }) {
  const w = world(), g = w.guard({ refusedSettleMs: 30_000, coinCheck: false, ...o.first }); w.submit = async () => { throw no(); }; assert.ok((await g.press(o.press)).e instanceof WalletRefusedError); w.submit = async (f) => f.id; w.coin = 'c1';
  await o.between?.(w, g); const h = o.next ? w.guard({ refusedSettleMs: 30_000, coinCheck: false, ...o.first, ...o.next }) : g, p = h.press(o.again ?? o.press); await sleep(45_000); return { w, h, ...(await p), ids: new Set(w.sent.map((f) => f.id)).size };
}
await part('I535 refused, and another call has its coin: the press is held and says so, no new transaction with another coin; it goes on as the same one when the coin is free, and as a new one when its time is over', async () => {
  for (const [name, freed] of [['the coin is free', true], ['its time is over', false]] as const) {
    const file = path.join(tempDir('coins-535-'), 'coins.json'), reg = new InflightRegistry(file), r = await refusedThen({ first: { coinCheck: reg }, between: async () => { assert.deepEqual(await reg.claim(rec('other', 'c0', { ttl: Date.now() + 60 * MIN })), []); } }), { w, h, e } = r;
    assert.equal(w.sent.length, 1, `${name}: made anew while the first one can land`); assert.ok(e instanceof PendingCallError && wasNotSent(e) && (e as any).cause instanceof CoinConflictError, String(e)); assert.equal(e.settled?.sameRequest, true); assert.ok(e.settled?.settlesAfter && e.message.includes(e.settled.settlesAfter) && /same shielded coin as "other"/.test(e.message), e.message);
    if (freed) { await reg.release('other'); const p = h.press(); await sleep(5_000); assert.deepEqual([w.sent.length, w.sent[1]?.id], [2, w.sent[0].id]); w.chain.add(w.sent[0].id); assert.equal((await p).v?.status, 'SucceedEntirely'); }
    else { await sleep(14 * MIN); w.submit = async (f) => { w.chain.add(f.id); return f.id; }; const two = await h.press(); assert.equal(two.v?.status, 'SucceedEntirely', String(two.e)); assert.equal(new Set(w.sent.map((f) => f.id)).size, 2); }
  }
});
await part('I535 refused, and its bytes cannot go just now for whatever reason (coinCheck off too): held, never made anew', async () => {
  const bad = (x: Record<string, unknown>) => (w: ReturnType<typeof world>, g: any) => { Object.assign(g.its.sdk, x); void w; };
  for (const [name, o] of Object.entries<Parameters<typeof refusedThen>[0]>({
    'its bytes cannot be read back': { between: bad({ fromBytes: async () => { throw new Error('bad bytes'); } }) }, 'an SDK that cannot read bytes': { between: bad({ fromBytes: undefined }) },
    'the count cannot be written': { between: (w) => { const put = w.j.put.bind(w.j); let n = 0; w.j.put = async (e: any) => { if (e.resent && !n++) throw new Error('EIO'); return put(e); }; } },
    'the account cannot be told for a moment': { first: { scope: 'A', scopeNow: () => { if (asks > 0 && --asks === 0) throw new Error('the wallet does not answer'); return 'A'; } }, between: () => { asks = 3; } },
  })) { const r = await refusedThen(o); assert.equal(r.ids, 1, `${name}: made anew`); assert.ok(wasNotSent(r.e) || r.w.sent.length === 2, `${name}: ${r.e}`); asks = 0; }
});
await part('I535 where the same bytes are not the way (docs/LIMITS.md 21): a new transaction, and only when the settling window is over', async () => {
  for (const [name, o] of Object.entries<Parameters<typeof refusedThen>[0]>({ 'holdUntold off': { first: { holdUntold: false } }, 'the private state is another one by now': { between: (w) => { w.state = { total: 5n }; } } })) {
    const t = Date.now(), r = await refusedThen(o); assert.equal(r.ids, 2, `${name}: ${r.e}`); assert.ok(r.w.at[1] - t >= 30_000, `${name}: after ${r.w.at[1] - t} ms`);
  }
});
await part('I540 refused, and pressed again in the other Unicode form, also with a patchState: the same transaction goes on', async () => {
  const w1 = 'Ünïque'.normalize('NFC'), w2 = w1.normalize('NFD'), patch = (s: string) => ({ args: [s], patchState: (x: any) => ({ ...x, word: s }) });
  for (const [press, again] of [[{ args: [w1] }, { args: [w2] }], [patch(w1), patch(w2)], [patch(w2), patch(w1)]]) assert.equal((await refusedThen({ press, again })).ids, 1, 'made anew while the first one can land');
  assert.equal((await refusedThen({ press: patch('a'), again: { ...patch('b'), args: ['a'] } })).ids, 2, 'patchState that puts something else there is another request');
});
await part('I542 a "no" to the first hand-over that comes after the bytes went once more: the coin of the second is held on; a "no" to that one frees it', async () => {
  const w = world(), answers: ((e: any) => void)[] = []; w.submit = () => new Promise((_, bad) => { answers.push(bad); }); const g = w.guard({ holdUntold: true }); assert.equal((await g.press()).e?.outcome, 'pending');
  for (let i = 0; i < 12 && w.sent.length < 2; i++) { const p = g.reconcile(); await sleep(MIN); await Promise.race([p, sleep(1)]); } assert.deepEqual([w.sent.length, w.sent[1]?.id], [2, w.sent[0].id], 'it never went once more');
  answers[0](no()); await sleep(5_000); assert.equal(w.left().length, 1, 'the coin of the second hand-over is free'); assert.equal((await other(w, 'c0')).length, 1); answers[1](no()); await sleep(5_000); assert.deepEqual(w.left(), []);
});
await part('I537 a chain reader without identity(): a device clock set forward gives no coin free either, nor does a chain that does not answer; the chain past its time does', async () => {
  const w = world(), t0 = performance.now(), base = Date.now(); w.chainTime = () => base + performance.now() - t0; let down = false; const its = w.reader(), g = w.guard({ chain: { genesis: its.genesis, observe: async (ids: string[]) => { if (down) throw new Error('down'); return its.observe(ids); } } });
  assert.equal((await g.press()).e?.outcome, 'pending'); await clockSet(60 * MIN, async () => { for (down of [false, true]) { const { e } = await g.press({ privateStateId: 'q' }); assert.ok(e instanceof CoinConflictError, `${down}: ${e}`); assert.equal(w.sent.length, 1); } }); down = false;
  const over = Date.now() + 11 * MIN; w.chainTime = () => over; w.submit = async (f) => { w.chain.add(f.id); return f.id; }; assert.equal((await g.press({ privateStateId: 'r' })).v?.status, 'SucceedEntirely', 'held for ever');
});
await part('I529 a device clock that is set forward while a call can land gives its coin to nobody; the chain past its time does', async () => {
  const w = world(), t0 = performance.now(), base = Date.now(); w.chainTime = () => base + performance.now() - t0; const g = w.guard(); assert.equal((await g.press()).e?.outcome, 'pending');
  await clockSet(60 * MIN, async () => { const { e } = await g.press({ privateStateId: 'q' }); assert.ok(e instanceof CoinConflictError, String(e)); assert.equal(w.sent.length, 1); });
});
await part('I529 cancelled or let go by a person after its page died: its coin is free at once', async () => {
  const w = world(), g = w.guard(), dead = { pid: 2 ** 22 + 7, host: os.hostname(), run: 'r', start: 't1', thread: 'w0' }, e = (x: object) => ({ key: w.K, id: 'dead', contractAddress: w.C, privateStateId: 'p', circuitId: 'pay', phase: 'built', network: 'g', mayCancel: true, owner: dead, prevHash: 'h', nextPrivateState: { total: 1n }, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), ...x }) as any;
  await w.j.create(e({})); await new InflightRegistry(w.file).claim(rec('dead', 'c0')); assert.equal((await g.cancel(w.K, { id: 'dead' } as any)).cancelled, true); assert.equal(await w.j.get(w.K), null); assert.deepEqual(w.left(), [], 'cancelled');
  await w.j.create(e({ network: 'another', phase: 'submitting', txIds: ['ab99'], ttl: new Date(Date.now() + 10 * MIN).toISOString() })); await new InflightRegistry(w.file).claim(rec('dead', 'c0')); await g.discard(w.K, { id: 'dead' } as any); assert.deepEqual(w.left(), [], 'discarded');
});

// ---- a process is killed at each step of a claim: the list is whole, nobody waits for it, and what was claimed is held or was never said to be
await part('F13 killed at any file call of a claim: the list is whole and the next one gets its answer at once', async () => {
  const dir = tempDir('coins-kill-'), src = new URL('../src/inflight.ts', import.meta.url).href; let done = false, held = 0;
  for (let at = 1; !done; at++) {
    assert.ok(at < 60, 'it never ends'); const f = path.join(dir, `k${at}.json`); fs.writeFileSync(f, JSON.stringify([good]));
    const code = `import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module'; const m = await import(${JSON.stringify(src)}); let n = 0; for (const k of ['openSync','writeSync','fsyncSync','closeSync','linkSync','renameSync','readFileSync','rmSync']) { const real = fs[k]; fs[k] = (...a) => { if (String(a[0]).startsWith('/proc')) return real(...a); if (++n === ${at}) process.kill(process.pid, 'SIGKILL'); return real(...a); }; } syncBuiltinESMExports(); await new m.InflightRegistry(${JSON.stringify(f)}).claim({ label: 'a', pid: 1, at: ${Date.now()}, ttl: ${Date.now() + 6e5}, zswap: ['c'], dust: [] }); process.stdout.write('claimed');`;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' }); done = r.signal === null; if (done) assert.equal(r.stdout, 'claimed', r.stderr);
    const l = labels(f); assert.ok(l[0] === 'old' && l.length <= 2, `after ${at}: ${l}`); held += l.length - 1; const t = performance.now(), c = await new InflightRegistry(f).claim(rec('z', 'c')); assert.equal(c.length, l.length - 1, `after ${at}`); assert.ok(performance.now() - t < 2_000, `after ${at}: waited`);
  }
  assert.ok(held >= 2, 'no kill after the write was seen');
});
await part('I561 a file given to several OS users keeps its mode at each claim and release; one that is made here is this user\'s alone', async () => {
  for (const mode of [0o666, 0o664, 0o640, 0o600]) { const f = path.join(tempDir('coins-mode-'), 'coins.json'), at = () => fs.statSync(f).mode & 0o777, was = process.umask(0o077); fs.writeFileSync(f, '[]'); fs.chmodSync(f, mode); const r = new InflightRegistry(f); try { await r.claim(rec('a', 'c0')); assert.equal(at(), mode, 'claim'); await r.release('a'); assert.equal(at(), mode, 'release'); } finally { process.umask(was); } }
  const f = path.join(tempDir('coins-mode-'), 'coins.json'); await new InflightRegistry(f).claim(rec('a', 'c0')); assert.equal(fs.statSync(f).mode & 0o777, 0o600);
  if (process.getuid?.() !== 0) return; // two OS users, for real
  const dir = tempDir('coins-users-'), g = path.join(dir, 'coins.json'); fs.chmodSync(dir, 0o777); fs.writeFileSync(g, '[]'); fs.chmodSync(g, 0o666);
  for (const uid of [1001, 1002]) { process.seteuid!(uid); try { assert.deepEqual(await new InflightRegistry(g).claim(rec(`u${uid}`, `c${uid}`)), []); } finally { process.seteuid!(0); } } assert.deepEqual(labels(g), ['u1001', 'u1002']);
});
await sleep(100); if (red.length) { console.log(`${red.length} red`); process.exit(1); } console.log(`${n} ok`); process.exit(0);
