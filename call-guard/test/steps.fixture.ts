// For test/steps.*.ts: a settlement of three calls (reveal, claimItem, claimProceeds) over the fake world of deploy.fixture.ts, on a
// device whose page can be killed at any of nine points: before the hand-over of a call, right after it, or when it is in a block and
// nobody was told, for each of the three. The chain holds which call every transaction made, so "landed twice" is read off the chain.
import { startCallGuard, type JoinResult, type StartSession } from '../start/index.ts';
import type { CallOutcome, Step, Steps } from '../start/index.ts';
import { Device, block, edit, memoryWorld, pageLiveness, sdkOf, chainOf, type More, type WorldIo } from './deploy.fixture.ts';
import { ADDR, PW, fakeProviders, type Hooks } from './start.fixture.ts';

export const STEPS = ['reveal', 'claimItem', 'claimProceeds'] as const, SPEC = { contractAddress: ADDR, privateStateId: 'bidder', compiledContract: { name: 'Auction' } };
/** The three calls as steps, each under the name of its circuit. */
export const each = (f: (circuit: string) => Step): Steps => Object.fromEntries(STEPS.map((s) => [s, f(s)]));
export const THREE = each((s) => (c) => c.callTx[s](7n)) as Record<(typeof STEPS)[number], Step>;
/** Steps under names of their own: named('first second', a, b). */
export const named = (names: string, ...fs: Step[]): Steps => Object.fromEntries(names.split(' ').map((n, i) => [n, fs[i]]));
export const POINTS = STEPS.flatMap((s, i) => (['before', 'after', 'landed'] as const).map((at) => ({ step: i, at, name: `${i + 1} ${s}: ${at === 'before' ? 'before the hand-over' : at === 'after' ? 'right after the hand-over' : 'in a block, nobody told'}` })));
/** guarded: the contract takes each call once and in this order (an assert of the circuit); open: it takes whatever comes. */
export class Auction {
  io: WorldIo; guarded: boolean; made = new Map<string, string>(); constructor(io: WorldIo, guarded: boolean) { this.io = io; this.guarded = guarded; }
  landed(step: string) { return Object.keys(this.io.read().landed).filter((id) => this.made.get(id) === step).length; }
  times() { return STEPS.map((s) => this.landed(s)); }
  /** Which calls the chain shows (what an app reads from the ledger state). */
  done() { return STEPS.map((s) => this.landed(s) > 0); }
  check(step: string) {
    if (!this.guarded) return; const i = STEPS.indexOf(step as any);
    if (this.landed(step)) throw new Error(`failed assert: ${step} was done already`);
    if (i > 0 && !this.landed(STEPS[i - 1])) throw new Error(`failed assert: ${STEPS[i - 1]} comes first`);
  }
}
export function sdkFor(auction: Auction, hooks: Hooks) {
  const sdk = sdkOf(auction.io, hooks);
  return { ...sdk, async createUnprovenCallTx(p: any, o: any) { auction.check(o.circuitId); const r = await sdk.createUnprovenCallTx(p, o); auction.made.set((r.private.unprovenTx as any).id, o.circuitId); return { ...r, private: { ...r.private, result: `${o.circuitId}(${(o.args ?? []).join()})` } }; } };
}
/** midnight-js' findDeployedContract, for the circuits of this contract. */
export const find = async (p: any, o: any) => {
  const ps = p.privateStateProvider; let signingKey = await ps.getSigningKey(o.contractAddress); if (!signingKey) { signingKey = { tag: 'schnorr', value: 'fe'.repeat(32) }; await ps.setSigningKey(o.contractAddress, signingKey); }
  if ('initialPrivateState' in o) await ps.forContract(o.contractAddress).set(o.privateStateId, o.initialPrivateState); const no = async () => { throw new Error('the unguarded handle was called'); };
  return { era: 'v9', compiledContract: o.compiledContract, contractAddress: o.contractAddress, callTx: Object.fromEntries(STEPS.map((s) => [s, no])), deployTxData: { era: 'v9', private: { signingKey, initialPrivateState: await ps.forContract(o.contractAddress).get(o.privateStateId) }, public: { contractAddress: o.contractAddress } } };
};
/** waitMs is how long a press waits for a block: long where everything lands at once (a loaded machine must not turn "done" into "checking"), short where nothing does. */
export const TIMING = { waitMs: 1_000, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 };
/** A page on device d. */
export const SHORT = { ...TIMING, waitMs: 150 };
export async function openOn(d: Device, auction: Auction, hooks: Hooks = {}, more: More = {}): Promise<StartSession> { return d.open(hooks, { sdk: sdkFor(auction, hooks) as any, find: find as any, timing: TIMING, ...more }); }
export async function room(cg: StartSession, fresh = false) { const j: JoinResult = fresh ? await cg.joinAsNew(SPEC, { votes: 0, secret: 's' }) : await cg.join(SPEC); if (!j.ok) throw new Error(`join: ${j.advice.code} ${(j.error as any)?.stack}`); return j.contract; }
/** The page dies at `point`: the n-th hand-over of this press. Resolves when it is dead (and what was handed over is in a block, for 'after' too: it lands while the page is closed). */
export async function cutAt(d: Device, auction: Auction, point: (typeof POINTS)[number], press: () => Promise<unknown>): Promise<void> {
  const { life } = d; let n = 0; const seen = life.steps.length; edit(auction.io, (w) => { w.landOnSubmit = true; });
  life.on = (what) => {
    if (what === 'hand over' && n++ === point.step) { if (point.at === 'before') { life.dead = true; throw new Error('killed'); } if (point.at === 'after') edit(auction.io, (w) => { w.landOnSubmit = false; }); }
    // 'answered' of that call: the node has the bytes (after) or it is in a block (landed); the page knows neither yet
    else if (what === 'answered' && n === point.step + 1) { life.dead = true; throw new Error('killed'); }
  };
  void seen; void press().catch(() => {}); for (let i = 0; !life.dead && i < 500; i++) await new Promise((r) => setTimeout(r, 2)); if (!life.dead) throw new Error('it was not cut');
  await new Promise((r) => setTimeout(r, 5)); life.on = undefined; edit(auction.io, (w) => { w.landOnSubmit = true; });
}
export const lands = block;
export type { CallOutcome };
export { memoryWorld, Device, startCallGuard, fakeProviders, chainOf, pageLiveness, PW };
