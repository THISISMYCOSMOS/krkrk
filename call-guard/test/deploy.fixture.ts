// For test/deploy.*.ts: a device whose process can die before any one of its writes or hand-overs, a midnight-js-like deployment
// builder (createUnprovenDeployTx), and a chain that can give a deployment any status. Built on test/start.fixture.ts.
import assert from 'node:assert/strict';
import { decode } from '../src/core/codec.ts';
import { randomBytes } from 'node:crypto';
import { MemoryLevel } from 'memory-level';
import { startCallGuard, type StartEnvironment, type StartOptions, type StartSession } from '../start/index.ts';
import { MemoryJournalStore, type JournalEntry, type JournalStore, type Liveness } from '../src/browser.ts';
import { BUSY } from '../src/core/types.ts';
import { isolatedLocks } from '../vault/locks.ts';
import type { LockManagerLike } from '../vault/index.ts';
import { COIN, PW, edit, fakeChain, fakeFind, fakeProviders, fakeSdk, type Hooks, type WorldIo } from './start.fixture.ts';

export { COIN, PW, edit, memoryWorld, type WorldIo } from './start.fixture.ts';
export const PSID = 'owner', SPEC = { compiledContract: { name: 'Counter' }, privateStateId: PSID, initialPrivateState: { count: 41 } };

/** Everything one process of a device can do to the outside: step() is asked before each. at: the one before which it dies. */
export class Life {
  steps: string[] = []; at = Infinity; dead = false;
  /** The transaction of the step 'hand over'. */ handing = '';
  /** Runs before a step; a throw is that step failing (a full disk, say), not the end of the process. */
  on: ((what: string) => void) | undefined;
  /** What a write costs besides (test/virtual-clock.ts): on a busy disk the page stands still for it. */ static cost: ((what: string) => void) | undefined;
  step(what: string) { this.live(); if (this.steps.length >= this.at) { this.dead = true; this.live(); } this.steps.push(what); Life.cost?.(what); this.on?.(what); }
  live() { if (this.dead) throw new Error('this process is dead'); }
}
class Disk extends MemoryLevel<string, string> {
  life: Life; constructor(life: Life) { super(); this.life = life; }
  async _put(k: any, v: any, o: any) { this.life.step('store'); return super._put(k, v, o); }
  async _del(k: any, o: any) { this.life.step('store'); return super._del(k, o); }
  async _batch(ops: any, o: any) { this.life.step('store'); return super._batch(ops, o); }
  async _clear(o: any) { this.life.step('store'); return (super._clear as any)(o); }
  async _get(k: any, o: any) { this.life.live(); return super._get(k, o); }
}
export class Journal extends MemoryJournalStore {
  life: Life; name: string; constructor(life: Life, name: string, from?: Journal) { super(); this.life = life; this.name = name; if (from) { this.m = new Map(from.m); this.tagKey = from.tagKey; } }
  async create(e: JournalEntry) { this.life.step(`${this.name} create ${e.phase}`); return super.create(e); }
  async put(e: JournalEntry) { this.life.step(`${this.name} put ${e.landed ? 'landed' : e.refused ? 'refused' : e.phase}`); return super.put(e); }
  async get(key: string) { this.life.live(); return super.get(key); }
  async list() { this.life.live(); return super.list(); }
  async remove(key: string, id?: string) { this.life.step(`${this.name} remove`); return super.remove(key, id); }
}
/** src/lock/weblocks.ts over a lock table: whoever wrote an entry is gone once its lock is free. */
export const pageLiveness = (locks: LockManagerLike): Liveness => {
  const run = randomBytes(16).toString('hex');
  return { me: () => ({ pid: 0, host: 'browser-tab', run }), alive: () => false, withLock: (key, fn) => locks.request(`call-guard:${key}`, { ifAvailable: true }, (l) => (l ? fn() : BUSY)) as any };
};

/** What was made for a deployment: what the chain would hold, and what must (and must not) be on the device. */
export interface Made { address: string; key: { tag: string; value: string }; state: any; tx: string }
export interface More extends Partial<StartEnvironment> { opts?: Partial<StartOptions>; coin?: () => string; networkId?: string; ttlSeconds?: number }

/** One device: `open` a page on it; `died()` is the same device after its process ended, wherever that was. */
export class Device {
  io: WorldIo; made: Made[]; life = new Life(); level: Disk; journal: Journal; deploys: Journal; locks = isolatedLocks();
  /** test/situations.node.fixture.ts: the same device under the Node start path. `heir`: `to` is `from` after its process ended. */
  /** The time limits the package is shipped with, whatever a test asks for (SLOW=, test/situations.x.ts). */ static asShipped = false;
  static node?: { start(d: Device, opts: StartOptions, env: StartEnvironment): Promise<StartSession>; heir(from: Device, to: Device): void };
  constructor(io: WorldIo, made: Made[] = [], from?: Device) {
    if (from) Device.node?.heir(from, this);
    this.io = io; this.made = made; this.level = new Disk(this.life);
    this.journal = new Journal(this.life, 'calls', from?.journal); this.deploys = new Journal(this.life, 'deploys', from?.deploys);
  }
  async died(): Promise<Device> {
    const d = new Device(this.io, this.made, this); this.life.dead = true;
    let rows: { type: 'put'; key: string; value: string }[] = [];
    // nothing writes any more, but what the page had begun may still close the store under this
    for (let i = 0; ; i++) { try { rows = []; if (this.level.status !== 'open') await this.level.open(); for await (const [key, value] of this.level.iterator()) rows.push({ type: 'put', key, value }); break; } catch (e) { if (i > 20) throw e; await new Promise((r) => setTimeout(r, 2)); } }
    if (rows.length) await d.level.batch(rows); d.life.steps = [];
    return d;
  }
  async open(hooks: Hooks = {}, more: More = {}): Promise<StartSession> {
    const { opts, coin, networkId, ttlSeconds, ...env } = more, { io, life, made } = this;
    const providers = fakeProviders(io, hooks, { networkId: networkId ?? 'undeployed', ...(ttlSeconds ? { ttlSeconds } : {}) });
    if (coin) providers.walletProvider.getCoinPublicKey = coin;
    const submit = providers.midnightProvider.submitTx; providers.midnightProvider.submitTx = async (tx) => { life.handing = tx.id; life.step('hand over'); const id = await submit(tx); life.step('answered'); return id; };
    return (Device.node ? (o: StartOptions, e: StartEnvironment) => Device.node!.start(this, o, e) : startCallGuard)({ backup: 'remind', providers, name: 'unit-dapp', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'en', ...opts }, {
      journal: this.journal, deployJournal: this.deploys, liveness: pageLiveness(this.locks), locks: this.locks, levelFactory: () => this.level, password: () => PW, chain: chainOf(io), sdk: sdkOf(io, hooks), find: fakeFind(),
      buildDeploy: buildDeploy(io, made), timing: { waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 }, ...env, ...(Device.asShipped ? { timing: {} } : {}) });
  }
}
/** statuses: transaction id -> what the block says of it (default SucceedEntirely). */
export const statuses = new Map<string, string>();
export function chainOf(io: WorldIo) {
  const c = fakeChain(io);
  return { ...c, observe: async (ids: string[]) => { const a = await c.observe(ids); const s = a.found && statuses.get(a.found.txId); return s ? { ...a, found: { ...a.found!, status: s as any } } : a; } };
}
export const sdkOf = (io: WorldIo, hooks: Hooks) => ({ ...fakeSdk(io, hooks), txBytes: (tx: any) => new TextEncoder().encode(JSON.stringify(tx)), fromBytes: (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)) });
/** createUnprovenDeployTx: a new address, a drawn signing key unless one is given, and the state the constructor made. */
export const buildDeploy = (io: WorldIo, made: Made[], ttlMs = 600_000) => async (p: any, o: any) => {
  if (typeof p.walletProvider.getEncryptionPublicKey() !== 'string' || ('initialPrivateState' in o) !== ('privateStateId' in o)) throw new Error('not what createUnprovenDeployTx takes');
  if (o.args?.[0] === 'throws') throw new Error('constructor assert');
  const tx = randomBytes(32).toString('hex'), address = randomBytes(32).toString('hex'), key = o.signingKey ?? { tag: 'schnorr', value: randomBytes(32).toString('hex') };
  const state = o.args?.[0] === 'no state' || (!('initialPrivateState' in o) && o.args?.[0] !== 'a state all the same') ? undefined : o.args?.[0] === 'a function' ? { m: () => 1 } : { ...o.initialPrivateState, args: o.args ?? [], secret: randomBytes(16).toString('hex') };
  made.push({ address, key, state, tx });
  return { era: 'v9', public: { contractAddress: address, initialContractState: 'cs' }, private: { signingKey: key, initialPrivateState: state, unprovenTx: { id: tx, ttl: io.read().chainTime + ttlMs } } };
};

/** What the device's vault holds for a contract. */
export const held = async (s: StartSession, address: string, id = PSID) => ({ key: await s.vault.getSigningKey(address as any) as any, state: await s.vault.forContract(address).get(id) as any });
export const landed = (io: WorldIo) => Object.keys(io.read().landed);
/** Every transaction the node was handed. */
export const sent = (io: WorldIo) => { const w = io.read(); return [...new Set([...Object.keys(w.landed), ...Object.keys(w.mempool)])]; };
export const block = (io: WorldIo) => edit(io, (w) => { for (const id of Object.keys(w.mempool)) w.landed[id] = Object.keys(w.landed).length + 1; w.mempool = {}; });
/** The mempool forgets it, and chain time passes every TTL. */
export const expire = (io: WorldIo, ms = 700_000) => edit(io, (w) => { w.mempool = {}; w.chainTime += ms; });
/** No key and no state of `made` in a value that leaves the start path (an error with its message, stack and causes too). */
export function clean(value: unknown, made: readonly Made[]): void {
  const seen = new Set<unknown>(), parts: string[] = [];
  const walk = (x: unknown, name = '') => {
    if (typeof x === 'string') parts.push(x);
    if (typeof x !== 'object' || x === null || seen.has(x) || name === 'contract' || name === 'run') return; // contract: the joined handle, whose deployTxData is midnight-js' own
    seen.add(x);
    for (const k of new Set([...Object.keys(x), ...(x instanceof Error ? ['message', 'stack', 'cause', 'name'] : [])])) { parts.push(k); walk((x as any)[k], k); }
  };
  walk(value); const all = parts.join('\n');
  for (const m of made) for (const secret of [m.key.value, m.state?.secret]) assert.ok(!secret || !all.includes(secret), 'a signing key or a private state got out');
}
export type { JournalStore };
export { COIN as ACCOUNT };
/** I206: the marker of what a press said itself goes a moment later: until no landed entry is left (or as long as that takes to be sure). */
export const emptied = async (d: Device) => { for (let i = 0; i < 80; i++) { if (![...d.journal.m.values(), ...d.deploys.m.values()].some((x) => decode<JournalEntry>(x).landed)) return; await new Promise((r) => setTimeout(r, 5)); } };
