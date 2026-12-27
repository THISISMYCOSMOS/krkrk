// The situation table (criterion 13) on the Node start path (path n): the same rows, the same situations and the same questions as in the browser
// (test/situations.unit.ts, test/situations.more.unit.ts), asked of startCallGuardNode() over folders (test/situations.node.fixture.ts).
//   node test/situations.node.unit.ts [part of an id...]
import assert from 'node:assert/strict';
import { NODE_DOCS, forms } from './situations.node.fixture.ts';
import { ACTS } from './situations.fixture.ts';
import { cells, type Cell } from './situations.run.ts';
import { jobsOf } from './situations.unit.ts';
import { X } from './situations.x.ts';
import { MORE, MORE_ROWS, adoptTyped } from './situations.more.unit.ts';
import './fast-kdf.ts';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as core from '../src/index.ts';
import { fakeProviders } from './start.fixture.ts';
import { PW } from './deploy.fixture.ts';
import { Fault, PLAIN, SPEC, rawVault, sentence, wait, type Page } from './situations.fixture.ts';

const jobs = [...jobsOf([...ACTS, NODE_DOCS]), ...MORE].filter((j) => j.col !== 's-old' && !(j.row === 'adopt' && j.col === 'a-nfc')); // (s-old is made in another way below; a-nfc: docs/status/table.ts)
/** a-nfc: the request is cut off (or the first writes of a joining are), and each start gives the password as the other keyboard types it. */
const nfc = jobs.filter((j) => (['first', 'adopt', 'cancel'].includes(j.row) ? j.col === 'cut-before' : j.col === 'cut-after') && !jobs.some((x) => x.row === j.row && x.col === 'a-nfc')).map((j) => ({ ...j, col: 'a-nfc', run: async (c: Cell) => { const f = { n: 0 }; await forms.run(f, () => j.run(c)); assert.ok(f.n > 1, 'started once only'); if (j.row === 'adopt') { const x = new X(ACTS[0], c); await adoptTyped(x); x.w.stop();  } } }));
/** s-old (I261): there was no start path in Node before, but there were call-guard's pieces: an app with createCallGuard, a FileJournalStore and a store of its own.
 * It died with a request in a block and nobody told; then the app of this version comes with join({ adopt }). */
const old = mkdtempSync(path.join(tmpdir(), 'cg-pieces-')); process.on('exit', () => rmSync(old, { recursive: true, force: true })); let made = 0;
let turn: Promise<unknown> = Promise.resolve(); // (the guard of one process does one request of a private state at a time, whichever journal it has)
const pieces = (x: X): ReturnType<typeof piecesOf> => { const p = turn.then(() => piecesOf(x)); turn = p.catch(() => {}); return p; };
async function piecesOf(x: X) {
  const { w } = x, plain = x.a.row === 'plain', f = new Fault(), hooks = w.hooksOf(w.d, f), dir = path.join(old, `app-${++made}`), env = w.env(w.d, f, hooks) as any; let state: any = { votes: 0, secret: 's' }, deaf = false;
  const store = { forContract: () => ({ get: async () => structuredClone(state), set: async (_: string, v: unknown) => { state = structuredClone(v); } }), setContractAddress() {} }, journal = (pw = PW) => new core.FileJournalStore(dir, pw);
  const g = core.createCallGuard({ ...fakeProviders(w.io, hooks), privateStateProvider: store } as any, { journal: journal(), scope: f.account, chain: { ...env.chain, observe: async (ids: string[]) => { if (deaf) throw new Error('fetch failed'); return env.chain.observe(ids); } }, sdk: env.sdk, waitMs: 40, pollMs: 2, ttlMarginMs: 1_000, refusedSettleMs: 5 } as any);
  const one = { compiledContract: {}, contractAddress: SPEC.contractAddress, privateStateId: SPEC.privateStateId }, call = (circuitId: string, args: unknown[]) => g.callTx({ ...one, circuitId, args } as any);
  await call('vote', [9n]); f.relayed = () => { deaf = true; w.hit('an open entry of the old journal'); };
  await (plain ? g.callTx({ compiledContract: {}, contractAddress: PLAIN.contractAddress, circuitId: 'reveal', args: [1n] } as any) : x.a.row === 'batch' ? g.batch({ ...one, calls: [{ circuitId: 'reveal', args: [1n] }, { circuitId: 'claimItem', args: [1n] }] } as any) : call('reveal', [1n])).then(() => assert.fail('it heard'), () => {});
  assert.equal(x.sum(), 1, 'it is in a block');
  return { state: () => state, give: (pw?: string) => async () => ({ state: structuredClone(state), signingKey: null, journal: journal(pw) }) };
}
const opened = async (x: X) => { x.p = await x.w.page(undefined, { timing: x.a.timing }); x.w.code = await x.w.p.ready(x.p.s); };
/** The page of this version, with what the one before had. */
async function moved(x: X) {
  const o = await pieces(x); await opened(x); const j: any = await x.p.s.join(SPEC, { adopt: o.give() }); assert.ok(j.ok, j.advice?.text); x.p.c = j.contract;
  if (x.a.row === 'plain') { const k: any = await x.p.s.join(PLAIN, { adopt: async () => ({ journal: (await o.give()()).journal }) }); assert.ok(k.ok, k.advice?.text); x.p.plain = k.contract; }
}
const votesOf = async (p: Page) => ((await rawVault(p.s.vault).forContract(SPEC.contractAddress).get(SPEC.privateStateId!)) as any)?.votes;
const OLD: Record<string, (x: X) => Promise<void>> = {
  ...Object.fromEntries(['call', 'plain', 'batch'].map((row) => [row, async (x: X) => { await moved(x); await x.follow(); }])),
  ...Object.fromEntries(['backup', 'restore', 'recover', 'result'].map((row) => [row, async (x: X) => { await moved(x); await MORE_ROWS[row](x, 's-old', undefined); }])),
  async adopt(x) { await moved(x); assert.equal(await votesOf(x.p), 2, 'with what the open request did'); await x.follow(); },
  /** "I am new here" while there is an older journal that was not taken over: nothing goes past it; taken over, the data of the version before stays. */
  async first(x) {
    const o = await pieces(x); await opened(x); const no: any = await x.p.s.join(SPEC, { adopt: o.give('Not-The-Password!4711-x') }); assert.ok(!no.ok); sentence(no.advice); const anew = () => x.p.s.joinAsNew(SPEC, { votes: 0, secret: 'of a new person' }), past: any = await anew(); assert.ok(!past.ok, 'the old journal was left behind'); sentence(past.advice); x.say(`(${past.advice.code})`); assert.equal(await votesOf(x.p), undefined);
    assert.ok((await x.p.s.join(SPEC, { adopt: o.give() })).ok); const j: any = await anew(); assert.ok(j.ok); assert.equal(await votesOf(x.p), 2, 'written over'); x.p.c = j.contract; await wait(5); await x.follow();
  },
};
const before = Object.entries(OLD).map(([row, run]) => ({ row, col: 's-old', run: async (c: Cell) => { const x = new X(ACTS.find((a) => a.row === row) ?? ACTS[0], c); c.world = x.w; try { await run(x); } finally { x.w.stop(); } } }));
await cells('n', [...jobs, ...nfc, ...before]);
