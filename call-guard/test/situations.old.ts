// For test/situations*.unit.ts, column s-old: the app as it was before the start path, with call-guard's pieces: createCallGuard over a journal and a store of its own.
import assert from 'node:assert/strict';
import * as core from '../src/index.ts';
import { fakeProviders } from './start.fixture.ts';
import { Fault, KEY, OTHER, PLAIN, SPEC, codeOf, sentence, wait } from './situations.fixture.ts';
import type { X } from './situations.x.ts';

/** Where that app kept its journal (test/situations.node.unit.ts: a folder). A function that opens it again. */
export const OWN = { journal: (): (() => core.JournalStore) => { const j = new core.MemoryJournalStore(); return () => j; } };
let turn: Promise<unknown> = Promise.resolve(); // (the guard of one process does one request of a private state at a time, whichever journal it has)
export type Old = Awaited<ReturnType<typeof make>>;
/** An old app on the device of x. `at`: another contract than SPEC, without a private state. */
async function make(x: X, signingKey: unknown, at?: { contractAddress: string }) {
  const { w } = x, f = new Fault(), hooks = w.hooksOf(w.d, f), journal = OWN.journal(), env = w.env(w.d, f, hooks) as any; let state: any = { votes: 0, secret: 's' }, deaf = false;
  const store = { forContract: () => ({ get: async () => structuredClone(state), set: async (_: string, v: unknown) => { state = structuredClone(v); } }), setContractAddress() {} };
  const guard = () => core.createCallGuard({ ...fakeProviders(w.io, hooks), privateStateProvider: store } as any, { journal: journal(), scope: f.account, chain: { ...env.chain, observe: async (ids: string[]) => { if (deaf) throw new Error('fetch failed'); return env.chain.observe(ids); } }, sdk: env.sdk, waitMs: 40, pollMs: 2, ttlMarginMs: 1_000, refusedSettleMs: 5 } as any);
  const g = guard(), of = at ?? { contractAddress: SPEC.contractAddress, privateStateId: SPEC.privateStateId };
  const call = (circuitId: string, args: unknown[]) => g.callTx({ compiledContract: {}, ...of, circuitId, args } as any);
  return {
    call, get state() { return state; },
    /** Its request goes into a block, and it is not told: an open entry stays. */
    async lose(circuitId: string, args: unknown[]) { f.relayed = () => { deaf = true; w.hit('an open entry of the old journal'); }; await call(circuitId, args).then(() => assert.fail('it heard'), () => {}); f.relayed = undefined; assert.ok(deaf); },
    /** What join(spec, { adopt }) is given. */
    give: async (): Promise<any> => (at ? { journal: journal() } : { state: structuredClone(state), signingKey, journal: journal() }),
    /** It is opened once more, as the developer is told to do. */
    async finish() { deaf = false; const h = guard(); for (const r of await h.reconcile()) if (r.entry) await h.acknowledge(r.key, { id: r.entry.id }).catch(() => {}); assert.equal((await h.pending()).entries.length, 0); },
  };
}
export const oldAppOf = (x: X, signingKey: unknown, at?: { contractAddress: string }): Promise<Old> => { const p = turn.then(() => make(x, signingKey, at)); turn = p.catch(() => {}); return p; };
/** s-old (I280): it died with a request in a block and nobody told. */
export const pieces = (x: X, signingKey: unknown) => { const p = turn.then(async () => { const o = await make(x, signingKey); await o.call('vote', [9n]); await o.lose('reveal', [1n]); assert.equal(x.sum(), 1, 'it is in a block'); return o; }); turn = p.catch(() => {}); return p; };
/** Every join of that contract on this page gives what the old app has: the one line an app that had one adds (docs/START-DETAILS.md). */
export function adopting(x: X, o: Old, at = SPEC.contractAddress, p = x.p) {
  const s = p.s as any, last: { j?: any } = {}, join = async (spec: any, more: any) => { const mine = spec.contractAddress === at, j = await s.join(spec, mine ? { ...more, adopt: o.give } : more); if (mine) last.j = j; return j; };
  p.s = new Proxy(s, { get: (t, k) => (k === 'join' ? join : typeof t[k] === 'function' ? t[k].bind(t) : t[k]) }) as any; return last;
}
/** Opened with what the old app has, as x.start() opens one that had none. */
async function open(x: X, o: Old, first: boolean) {
  if (first) { x.p = await x.w.page(undefined, { timing: x.a.timing }); x.w.code = await x.w.p.ready(x.p.s); } else await x.again({ attach: false });
  if (first && x.a.row === 'key') assert.ok((await x.p.s.joinAsNew({ ...SPEC, contractAddress: OTHER }, { votes: 0, secret: 's' })).ok);
  return adopting(x, o, x.a.row === 'plain' ? PLAIN.contractAddress : undefined);
}
/** The columns of a request (I344, I347): the old app stays open in a tab beside this page. What it has under way stops every press here before anything goes; what it did by itself is seen; and what a press here did is not done again. */
export async function beside(x: X) {
  const plain = x.a.row === 'plain', o = await oldAppOf(x, KEY, plain ? PLAIN : undefined), own = x.a.row === 'call' || plain ? ['reveal', [1n]] as const : x.a.row === 'docs' ? ['vote', [1n]] as const : ['vote', [5n]] as const;
  await o.call('vote', [9n]); await open(x, o, true); await x.a.prep(x.w, x.p, false); await wait(10);
  const key = x.a.row === 'key'; await o.lose(...own); const n = x.w.all().length;
  if (key) { const r = await x.press(x.p, 1); assert.ok(r.ok, codeOf(r)); } // (no call, and nothing of the call depends on it: it goes, and the new key has to outlive what follows)
  else { const no = await x.press(x.p, 1, { alone: false }); assert.deepEqual([no.ok, no.advice?.code], [false, 'previous-call-open'], codeOf(no)); assert.equal(x.w.all().length, n, 'it went'); }
  await o.finish(); if (plain) { const q = await x.press(x.p, 2); assert.ok(q.ok, codeOf(q)); return x.end(x.p, 1, 2); } // (nothing is left of a finished request without a private state: docs/LIMITS.md 35)
  if (!key) { const seen = await x.press(x.p, 2, { alone: false }); assert.deepEqual([seen.ok, seen.advice?.code], [false, 'changed-elsewhere'], codeOf(seen)); assert.equal(x.w.all().length, n); }
  const last = await open(x, o, false); await x.a.prep(x.w, x.p, false).then(() => assert.fail('joined over what the old app did'), (e) => { if (!last.j) throw e; }); assert.equal(last.j.advice.code, 'changed-elsewhere'); sentence(last.j.advice); assert.ok((await last.j.choose('old')).ok, 'the data of the old app'); await x.a.prep(x.w, x.p, false); if (key) return x.end();
  if (own[1][0] === 1n) { const q = await x.press(x.p, 2); assert.ok(q.ok, codeOf(q)); return x.end(x.p, 1, 2); } await x.follow();
}
