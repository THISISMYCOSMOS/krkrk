// The journal between 0.1.1-rc3 (its last code before I50, from git) and this checkout, on ONE journal folder written by
// each version's own FileJournalStore: an upgrade, an old tab beside a new one, a step back.
//   node test/upgrade.rc3.ts      (UPGRADE_RC3_REF=<git ref>, UPGRADE_GIT_DIR=<dir>: as test/upgrade.unit.ts)
//   1. entries rc3 left have no `req`: the arguments are not known, so the same circuit is held once, another never (I50)
//   2. `noResend` as rc3 wrote it: nothing sends those bytes again. rc3 refuses every press until TTL + margin; here a press of another
//      circuit goes past it, and one of the same circuit is held as in rc3 (no `req`: it may be the same wish), then goes (I47)
//   3. a marker of this version read by rc3: settled and kept, never a conflict, also after the state moved on. Its next press is
//      not held (in the slot: sent, and named in `earlier`), or held whatever the request (aside): rc3 knows no requests
//   4. an open entry of this version settled by rc3: stored and removed, nobody told (the limit of an old tab)
//   5. I55: the return value: an entry rc3 left has none, and that is said; rc3 settles one of this version that has one, and keeps it on a
//      marker it only looks at. I54: a call rc3 is running cannot be cancelled from here; one cancelled here is never sent, and rc3 drops it
//   6. I56: a call of this version without private state, settled by rc3: read as "already saved", nothing is written to the store, and
//      a marker stays; rc3 itself refuses to make one, so the two never send the same request beside each other
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as now from '../src/index.ts';

const GIT_DIR = process.env.UPGRADE_GIT_DIR ?? path.dirname(fileURLToPath(import.meta.url));
const git = (...a: string[]) => execFileSync('git', a, { cwd: GIT_DIR, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const has = (ref: string) => { try { git('cat-file', '-e', ref); return true; } catch { return false; } };
const ref = process.env.UPGRADE_RC3_REF ?? ['54f9a86'].find(has) ?? (() => { try { return git('log', '--all', '--format=%h', '-1', '--grep=^call-guard docs: R5 (I49'); } catch { return ''; } })();
if (!ref || !has(ref)) { console.error('upgrade.rc3: the 0.1.1-rc3 commit is not in this clone (shallow checkout?). Fetch the full history (fetch-depth: 0) or set UPGRADE_RC3_REF.'); process.exit(1); }
const prefix = has(`${ref}:call-guard/src/index.ts`) ? 'call-guard/' : '';
const root = mkdtempSync(path.join(tmpdir(), 'cg-rc3-'));
const files = git('ls-tree', '-r', '--full-tree', '--name-only', ref, `${prefix}src`).split('\n').filter(Boolean);
for (const f of files) { const to = path.join(root, 'code', f.slice(prefix.length)); mkdirSync(path.dirname(to), { recursive: true }); writeFileSync(to, execFileSync('git', ['show', `${ref}:${f}`], { cwd: GIT_DIR })); }
const old: typeof now = await import(pathToFileURL(path.join(root, 'code/src/index.ts')).href);
assert.equal(JSON.parse(git('show', `${ref}:${prefix}package.json`)).version, '0.1.1-rc3');
assert.ok(!files.some((f) => f.endsWith('core/request.ts')), `${ref} already has I50`);

const PW = 'upgrade-journal-password'; const K = now.keyOf('c', 'p'); let folders = 0;
const refusal = () => Object.assign(new Error('Wallet is locked'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'Wallet is locked' });
/** One device: a chain, a stored state, a wallet; both versions' guards work on it. */
function device() {
  const dir = path.join(root, `j${folders++}`);
  const d = {
    chain: new Set<string>(), sent: [] as string[], state: { total: 0n } as any, builds: 0, wallet: 'ok' as 'ok' | 'locked' | 'gone', dir, returns: undefined as unknown, prove: undefined as Promise<void> | undefined,
    guard(v: typeof now, extra: Record<string, unknown> = {}) {
      const g = v.createCallGuard({ privateStateProvider: { get: async () => d.state, set: async (_k: string, x: any) => { d.state = x; } },
        midnightProvider: { submitTx: async (f: any) => { d.sent.push(f.id); if (d.wallet === 'locked') throw refusal(); if (d.wallet === 'gone') throw new Error('Remote API shut down'); d.chain.add(f.id); return f.id; } } } as any, {
        journal: new v.FileJournalStore(dir, PW), waitMs: 60, pollMs: 2, refusedSettleMs: 0, ...extra,
        chain: { genesis: async () => 'g', observe: async (ids: string[]) => { const id = ids.find((i) => d.chain.has(i)); return { time: new Date(), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; } } as any,
        sdk: { createUnprovenCallTx: async () => ({ private: { result: d.returns, nextPrivateState: d.state === null ? undefined : { total: d.state.total + 1n }, unprovenTx: { id: `ab${(d.builds++).toString(16).padStart(4, '0')}`, ttl: Date.now() + 600_000 } } }),
          submitTxAsync: async (p: any, x: any) => { await d.prove; return p.midnightProvider.submitTx(x.unprovenTx); }, inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
          txBytes: (f: any) => new TextEncoder().encode(JSON.stringify(f)), fromBytes: async (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)) } as any } as any);
      const press = (args: unknown[] = ['yes'], circuitId = 'vote') => g.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId, args } as any).then((r: any) => ({ v: r, e: undefined as any }), (e: any) => ({ v: undefined as any, e }));
      return Object.assign(g, { press });
    },
    entry: async () => (await new now.FileJournalStore(dir, PW).get(K)) as any, count: () => [d.chain.size, Number(d.state.total)],
  };
  return d;
}
const HOLD = { holdUntold: true }; let n = 0; const ok = (what: string) => { n++; console.log(`ok ${what}`); };

{ // 1
  const d = device(); d.wallet = 'gone'; assert.equal((await d.guard(old).press()).e.outcome, 'pending'); const e = await d.entry(); assert.ok(e.tx && !('req' in e)); d.wallet = 'ok'; d.chain.add(e.txIds[0]);
  const g = d.guard(now, HOLD); const [r] = await g.reconcile(); assert.deepEqual([r.outcome, r.reason, r.journal], ['stored', 'landed-untold', 'kept'], r.detail);
  assert.ok((await g.press([1n], 'reveal')).v, 'another circuit goes at once'); assert.deepEqual(d.count(), [2, 2]);
  const h = await g.press(['no']); assert.deepEqual([h.e.settled.outcome, h.e.settled.reason, 'sameRequest' in h.e.settled], ['stored', 'landed-untold', false], h.e.message); assert.match(h.e.message, /its arguments are not known/); assert.deepEqual(d.count(), [2, 2]);
  assert.ok((await g.press(['no'])).v); assert.deepEqual(d.count(), [3, 3]); assert.equal((await g.pending()).entries.length, 0);
  ok('1. an entry rc3 left open landed: kept until told; another circuit goes at once, the same circuit is held once (arguments not known), then sent');
}
{ // 2
  const d = device(); d.wallet = 'gone'; const g3 = d.guard(old); await g3.press(); d.wallet = 'locked'; await g3.reconcile(); await new Promise((r) => setTimeout(r, 80)); // sent again, refused
  const e = await d.entry(); assert.deepEqual([e.resent, typeof e.noResend, e.refused], [1, 'string', undefined]); d.wallet = 'ok'; const before = d.sent.length;
  for (let i = 0; i < 3; i++) assert.equal((await g3.press()).e?.name, 'PendingCallError'); assert.equal(d.sent.length, before, 'rc3: unlocked, and still nothing goes (until TTL + margin)');
  const g = d.guard(now, HOLD); for (let i = 0; i < 3; i++) { const r = await g.press(i ? ['no'] : ['yes']); assert.deepEqual([r.e?.name, r.e?.settled?.outcome, r.e?.settled?.reason], ['PendingCallError', 'pending', 'not-on-chain'], String(r.e)); } await g.reconcile(); assert.equal(d.sent.length, before, 'here too: not known whether it is that same request');
  const y = await g.press([1n], 'reveal'); assert.ok(y.v, String(y.e)); assert.deepEqual([d.sent.length, d.sent.includes(e.txIds[0]) && d.sent.lastIndexOf(e.txIds[0]) < before, y.v.earlier.reason, d.count()], [before + 1, true, 'refused-until-ttl', [1, 1]], 'another circuit goes past it; its bytes do not go');
  const side = (await g.pending()).entries; assert.equal(side.length, 1); assert.deepEqual((await d.guard(old).reconcile()).map((x) => [x.outcome, x.reason]), [['pending', 'refused-until-ttl']], 'rc3 reads the entry passed over as a refused call');
  ok('2. noResend as rc3 wrote it: rc3 refuses 3/3 presses after the wallet is unlocked; here the same circuit is held as well (3/3, nothing sent), another circuit goes past it at once, and rc3 reads what was passed over as a refused call');
}
for (const aside of [false, true]) { // 3
  const d = device(); d.wallet = 'gone'; const g = d.guard(now, HOLD); await g.press(); d.wallet = 'ok'; d.chain.add((await d.entry()).txIds[0]); assert.equal((await g.reconcile())[0].reason, 'landed-untold');
  if (aside) assert.ok((await g.press(['no'])).v); else d.state = { total: 7n }; // another call went past it / the app wrote the state itself
  const total = Number(d.state.total); const g3 = d.guard(old); const [r] = await g3.reconcile(); assert.deepEqual([r.outcome, r.reason, r.journal, Number(d.state.total)], ['stored', 'refused-landed', 'kept', total], r.detail);
  const landed = d.chain.size; const p = await g3.press(['later']);
  if (aside) { assert.equal(p.e?.name, 'RefusedCallLandedError'); assert.equal(d.chain.size, landed); assert.ok((await g3.press(['later'])).v); } // rc3 stops one call for whatever lies aside
  else assert.deepEqual([p.v?.earlier?.outcome, p.v?.earlier?.journal], ['stored', 'removed'], String(p.e)); // in the slot: as any landed call was in rc3, sent and mentioned in `earlier`
  assert.deepEqual([d.chain.size, Number(d.state.total), (await g3.pending()).entries.length], [landed + 1, total + 1, 0]);
  ok(`3. a marker of this version${aside ? ' moved aside' : ', the stored state changed since'}, read by rc3: settled and kept, no conflict; ${aside ? 'the next press is stopped once (whatever the request), then goes' : 'the next press goes and mentions it (`earlier`), as rc3 always did'}`);
}
{ // 4
  const d = device(); d.wallet = 'gone'; await d.guard(now, HOLD).press(); d.wallet = 'ok'; d.chain.add((await d.entry()).txIds[0]);
  const [r] = await d.guard(old).reconcile(); assert.deepEqual([r.outcome, r.journal], ['stored', 'removed']); assert.ok((await d.guard(now, HOLD).press()).v); assert.deepEqual(d.count(), [2, 2]);
  ok('4. (limit) an old tab settles an open entry of this version: stored and removed as it always did, so the next press of the same request goes; both are saved');
}
{ // 5
  const RET = [{ no: 2n ** 70n, tag: new Uint8Array([7]) }]; const says = (g: any, r: any) => { const x = g.circuitResult(r); return x.known ? x.value : x.why; };
  { const d = device(); d.wallet = 'gone'; await d.guard(old).press(); d.wallet = 'ok'; d.chain.add((await d.entry()).txIds[0]); const g = d.guard(now, HOLD); assert.equal(says(g, (await g.reconcile())[0]), 'not-recorded'); }
  { const d = device(); d.returns = RET; d.wallet = 'gone'; await d.guard(now, HOLD).press(); d.wallet = 'ok'; assert.deepEqual((await d.entry()).result, { value: RET }); d.chain.add((await d.entry()).txIds[0]); const [r] = await d.guard(old).reconcile(); assert.deepEqual([r.outcome, r.journal, d.count()], ['stored', 'removed', [1, 1]]); }
  { const d = device(); d.returns = RET; d.wallet = 'gone'; const g = d.guard(now, HOLD); await g.press(); d.wallet = 'ok'; d.chain.add((await d.entry()).txIds[0]); await g.reconcile(); assert.equal((await d.guard(old).reconcile())[0].journal, 'kept'); assert.deepEqual(says(g, (await g.reconcile())[0]), RET); }
  { const d = device(); let go!: () => void; d.prove = new Promise<void>((r) => { go = r; }); const press = d.guard(old).press(); while ((await d.entry())?.phase !== 'built') await new Promise((r) => setTimeout(r, 2));
    const c = await d.guard(now, HOLD).cancel(K, { id: (await d.entry()).id }); assert.deepEqual([c.cancelled, c.reason], [false, 'not-cancellable']); go(); assert.ok((await press).v); assert.deepEqual(d.count(), [1, 1]); }
  { const d = device(); d.prove = new Promise<void>(() => {}); const g = d.guard(now, HOLD); void g.press(); while ((await d.entry())?.phase !== 'built') await new Promise((r) => setTimeout(r, 2)); const e = await d.entry();
    assert.equal((await d.guard(now, HOLD).cancel(K, { id: e.id })).cancelled, true); await new now.FileJournalStore(d.dir, PW).put({ ...e, cancelled: new Date().toISOString(), owner: { pid: 999_999, host: e.owner.host, run: 'gone' } }); // as if its page had died just then
    d.prove = undefined; const [r] = await d.guard(old).reconcile(); assert.deepEqual([r.outcome, d.sent.length], ['dropped', 0]); assert.ok((await d.guard(old).press()).v); assert.deepEqual(d.count(), [1, 1]); }
  ok('5. the return value: none on an entry rc3 left (not-recorded); rc3 settles an entry that has one and keeps it on a marker; a call rc3 runs cannot be cancelled from here, one cancelled here is dropped by rc3 and never sent');
}
{ // 6
  const plain = (d: ReturnType<typeof device>) => { d.state = null; let sets = 0; let kept: unknown = null; Object.defineProperty(d, 'state', { get: () => kept, set: (x) => { sets++; kept = x; }, configurable: true }); return () => sets; };
  const press = (d: ReturnType<typeof device>, v: typeof now, args: unknown[] = ['yes'], extra: Record<string, unknown> = HOLD) => {
    return d.guard(v, extra).callTx({ contractAddress: 'c', circuitId: 'vote', args } as any).then((r: any) => ({ v: r, e: undefined as any }), (e: any) => ({ v: undefined as any, e }));
  };
  const only = async (d: ReturnType<typeof device>) => { const l = await new now.FileJournalStore(d.dir, PW).list(); assert.equal(l.unreadable.length, 0); return l.entries; };
  for (const left of ['open', 'refused', 'marker'] as const) {
    const d = device(), sets = plain(d); d.wallet = left === 'refused' ? 'locked' : 'gone'; await press(d, now); const [e] = await only(d); assert.equal(e.privateStateId, '');
    assert.equal((await d.guard(old).reconcile())[0].outcome, 'pending', 'not on chain yet: rc3 keeps it'); d.wallet = 'ok'; d.chain.add(e.txIds![0]);
    if (left === 'marker') await d.guard(now, HOLD).reconcile();
    const [r] = await d.guard(old).reconcile(); assert.equal(r.outcome, 'stored'); assert.equal(r.journal, left === 'open' ? 'removed' : 'kept'); assert.equal(sets(), 0, 'rc3 wrote to the store');
    const again = await press(d, now); if (left === 'open') assert.ok(again.v); else { assert.ok(again.e, 'held once'); assert.ok((await press(d, now)).v); } assert.deepEqual([d.chain.size, sets(), (await only(d)).length], [2, 0, 0]);
  }
  { const d = device(), sets = plain(d); d.wallet = 'locked'; await press(d, now); d.wallet = 'ok'; const [e] = await only(d); assert.ok((await press(d, now)).v); d.chain.add(e.txIds![0]); // went past, and both landed
    const [o] = await d.guard(old).reconcile(); assert.deepEqual([o.outcome, o.journal, sets()], ['conflict', 'kept', 0]); const [r] = await d.guard(now, HOLD).reconcile(); assert.deepEqual([r.outcome, r.reason, sets()], ['stored', 'refused-landed', 0]); }
  { const d = device(); plain(d); const r = await press(d, old, ['yes'], {}); assert.ok(old.wasNotSent(r.e)); assert.equal(d.sent.length, 0); }
  ok('6. a call without private state, settled by rc3: stored without a write, kept while open, a marker kept; two landings: rc3 keeps it for a person, this version says so; rc3 sends none itself');
}
rmSync(root, { recursive: true, force: true });
console.log(`\nupgrade.rc3: ${n} ok (0.1.1-rc3 = ${git('rev-parse', '--short', ref)}, ${files.length} files of src/, against this checkout)`);
