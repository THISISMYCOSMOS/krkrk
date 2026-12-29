// I254: a request that comes right after another one of the same page meets what the page still has to do about the first (0.1 s after an answer was given back its journal entry is marked
// as told, under the lock of that private state). Measured on the real Lace (docs/fixes/y-real.md 2): the second step of steps() was refused with 'previous-call-open' in 3 of 5, and a
// call right after a deployment once. Here the removal of that entry takes a while, and the next request is pressed in the middle of it: every kind after every kind.
//   node test/next.unit.ts        ONLY=steps,call for those that come second
import assert from 'node:assert/strict';
import { createGuardCore, PendingCallError } from '../src/guard.ts';
import { keyOf } from '../src/core/hash.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { ACTS, codeOf, DEPLOY, until, wait } from './situations.fixture.ts';
import { X } from './situations.x.ts';
import { onlyBalances } from '../src/providers.ts';

let passed = 0; const ok = (what: string) => { passed++; console.log(`ok ${what}`); }, cell: any = { say() {}, also() {}, limit() {} }, strict = process.env.STRICT !== '0';
/** The next entry that is taken out of a journal of this device takes until go(). meet(): from now on; does one come? */
function slow(d: any) {
  let armed = false, open!: () => void, hit = false; const gate = new Promise<void>((r) => { open = r; });
  for (const j of [d.journal, d.deploys, d.pays]) { const remove = j.remove.bind(j); j.remove = async (...o: [string, string]) => { if (armed) { armed = false; hit = true; await gate; } return remove(...o); }; }
  return { go: () => open(), arm: () => { armed = true; }, met: () => hit, async meet() { armed = true; for (let i = 0; i < 60 && !hit; i++) await wait(1); armed = false; return hit; } };
}
let pairs = 0, met = 0; const refused: string[] = [], by: Record<string, number> = {};
for (const a of ACTS) for (const b of ACTS) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(b.row)) continue;
  const x = new X(a, cell); x.p = await x.w.page(undefined, { timing: { ...a.timing, ...b.timing, toldMs: 15 } }); await x.w.p.ready(x.p.s); await a.prep(x.w, x.p, true); if (b !== a) await b.prep(x.w, x.p, false).catch(() => b.prep(x.w, x.p, true)); await wait(20);
  const h = slow(x.p.d), first = await a.press(x.w, x.p, 1); assert.ok(first.ok, `${a.row}: ${codeOf(first)}`); const hit = await h.meet(); pairs++; if (hit) { met++; by[a.row] = (by[a.row] ?? 0) + 1; }
  const second = b.press(x.w, x.p, 2); await wait(80); h.go(); const r = await second; if (!r.ok) refused.push(`${a.row} then ${b.row}: ${codeOf(r)}`);
  if (r.ok) { assert.ok(b.count(x.w, 2).every((n) => n === 1), `${a.row} then ${b.row}`); if (b === a) await b.kept(x.w, x.p); } x.w.stop();
}
{ // the two of the real Lace: a call on the contract that was just deployed; the steps of one press
  const x = new X(ACTS[3], cell); x.p = await x.w.page(undefined, { timing: { toldMs: 15 } }); await x.w.p.ready(x.p.s); const h = slow(x.p.d), dep: any = await x.p.s.deploy({ ...DEPLOY, privateStateId: 'owner1' }); assert.ok(dep.ok, codeOf(dep)); const a = await h.meet(), c = dep.contract.callTx, p = c[Object.keys(c)[0]](1n); await wait(80); h.go(); const r = await p; console.log(`  deploy, then a call on it: ${codeOf(r)}${a ? '' : ' (nothing met)'}`); if (!r.ok) refused.push(`deploy, a call on it: ${codeOf(r)}`); assert.ok(a, 'the deployment left nothing to do'); x.w.stop();
  const s = ACTS.find((q) => q.row === 'steps')!, y = new X(s, cell); y.p = await y.w.page(undefined, { timing: { ...s.timing, toldMs: 0 } }); await y.w.p.ready(y.p.s); await s.prep(y.w, y.p, true); await wait(20); const k = slow(y.p.d); let left = 0; k.arm(); const run = s.press(y.w, y.p, 1); while (!k.met() && left++ < 500) await wait(1); await wait(80); k.go(); const q = await run; console.log(`  the steps of one press: ${codeOf(q)}${k.met() ? '' : ' (nothing met)'}`); if (!q.ok) refused.push(`one press of steps: ${codeOf(q)}`); assert.ok(k.met()); y.w.stop();
}
console.log(`${pairs} pairs, ${met} met the work of the first; refused: ${refused.length}${refused.length ? `\n  ${refused.join('\n  ')}` : ''}`); if (strict) assert.deepEqual(refused, []); ok('every kind of request after every other one: what the page still had to do is waited for'); if (!process.env.ONLY) assert.ok(met >= 28, `only ${met} pairs met it: ${JSON.stringify(by)}`); console.log(JSON.stringify(by));

{ // the guard alone: who holds what, and what that means
  let n = 0; const world = () => {
    const at = `n${++n}`, key = keyOf(at, 'p'), w: any = { sent: [] as string[], chain: new Set<string>(), state: { total: 0n }, j: new MemoryJournalStore(), window: undefined as Promise<void> | undefined, save: undefined as Promise<void> | undefined, saving: 0, broke: false };
    let builds = 0; const live = nodeLiveness(), guard = (liveness = live) => createGuardCore({ privateStateProvider: { get: async () => w.state, set: async (_: string, v: any) => { w.saving++; await w.save; w.state = v; } }, walletProvider: { balanceTx: onlyBalances(async (t: unknown) => { await w.window; return t; }) }, midnightProvider: { submitTx: async (f: any) => { w.sent.push(f.id); if (w.broke) { setTimeout(() => w.chain.add(f.id), 60); throw new Error('socket hang up'); } w.chain.add(f.id); return f.id; } } } as any,
      { journal: w.j, liveness, waitMs: 30, pollMs: 2, holdUntold: false, chain: { genesis: async () => 'g', observe: async (ids: string[]) => { const id = ids.find((i) => w.chain.has(i)); return { time: new Date(), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; } } as any,
        sdk: { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { total: w.state.total + 1n }, unprovenTx: { id: `ab${(++builds).toString(16).padStart(4, '0')}`, ttl: Date.now() + 600_000 } } }), submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(await p.walletProvider.balanceTx(o.unprovenTx)), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) } as any } as any);
    return { w, key, guard, press: (g: any) => g.callTx({ contractAddress: at, privateStateId: 'p', circuitId: 'vote', args: [] }).then((v: any) => ({ v }), (e: any) => ({ e })) as Promise<any> };
  };
  // this page saves what landed, through another of its guards: that ends, and the press goes then. Another tab that does so is told at once, as ever
  for (const page of [true, false]) { const { w, guard, press } = world(), one = guard(), two = guard(page ? undefined : nodeLiveness()); let saved!: () => void; w.broke = true; const lost = await press(one); assert.ok(lost.e, 'its answer was lost'); w.broke = false; await wait(80); w.save = new Promise<void>((r) => { saved = r; });
    const from = w.saving, settle = one.reconcile(); await until('it saves', () => w.saving > from); const t = performance.now(), p = press(two); await wait(80); saved(); const r = await p; await settle;
    if (page) { assert.ok(r.v, `beside another guard of this page that was settling: ${r.e?.message}`); assert.equal(w.sent.length, 2); assert.equal(w.state.total, 2n); } else { assert.ok(r.e instanceof PendingCallError); assert.equal(w.sent.length, 1); } }
  // a call that waits at the wallet's window is not waited for: the second press hears it at once
  const y = world(), g1 = y.guard(), g2 = y.guard(nodeLiveness()); let yes!: () => void; y.w.window = new Promise<void>((s) => { yes = s; }); const c1 = y.press(g1); await until('its window', async () => (await y.w.j.list()).entries.length > 0); await wait(20);
  for (const g of [g1, g2]) { const t = performance.now(), q = await y.press(g); assert.ok(q.e instanceof PendingCallError, 'beside a running call'); assert.ok(performance.now() - t < 1_500, `${performance.now() - t} ms to say so`); } yes(); assert.ok((await c1).v); assert.equal(y.w.sent.length, 1);
  ok('what another guard of the page does is waited for; a running call and another tab are not');
}
console.log(`next: ${passed} ok`); process.exit(0);
