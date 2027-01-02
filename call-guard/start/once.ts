// call-guard/start: `once` (INVARIANTS I70-I72), for a request that must not happen twice whatever device it is pressed on. The contract
// keeps the ids of what was done (compact/once.compact) and refuses a second one: that is what holds, always. This file only lets a
// page know it before anything is proved, and say it in words: join({ ..., once }).
//   - The ledger is read right before a circuit is built, under the slot's lock and after the guard has settled what it knew itself: a
//     request that THIS device made and nobody was told of stays 'already-done' (I50).
//   - An unreadable ledger says nothing: the request goes (null, never "done"), because the contract refuses a second one anyway.
//   - After a failed call the ledger is read again. What the circuit's assert said is never read: only the ledger says "done".
//   - The whole contract state is read, by address: the indexer never learns which id was asked for.
import { addressOf } from '../src/core/hash.ts';
import { CallCancelledError, InvariantError, RefusedCallLandedError, PendingCallError, CallNotStoredError, NotSentError, wasRefused, type Sdk, type SettleResult } from '../src/browser.ts';

/** What a circuit gives once(): the 32 random bytes this person has on every device, and the name of the request. */
export interface OnceRequest {
  secret: Uint8Array;
  /** Text as pad(32, "...") in Compact gives it (UTF-8, at most 32 bytes), or 32 bytes. It can be done once ever: put what may be done again into it. */
  name: string | Uint8Array;
}
export interface OnceSpec {
  /** ledger of the compiled contract (contract/index.js). It must export onceUsed. */
  ledger: (state: any) => { onceUsed: { member(id: Uint8Array): boolean } };
  /** For each circuit that calls once(): the same secret and name as in the circuit. privateState is what this device holds (undefined without one). */
  circuits: Record<string, (press: { args: readonly any[]; privateState: any }) => OnceRequest | Promise<OnceRequest>>;
}

/** The secret, the name or the ledger function is not what once() takes: for the developer. Nothing was sent. The secret is never in it. */
export class OnceConfigError extends NotSentError { constructor(why: string) { super(`call-guard/start: once: ${why}; not sent`); this.name = 'OnceConfigError'; } }
/** The ledger has the id already: another device did it, or this one did and was told. Nothing was sent. */
export class OnceUsedError extends NotSentError { constructor() { super('call-guard/start: once: the ledger shows that this request is done; not sent'); this.name = 'OnceUsedError'; } }

/** A wrong `once` in the options: thrown before any person sees the page. */
export function checkOnce(s: OnceSpec | undefined): void {
  if (s !== undefined && (typeof s?.ledger !== 'function' || !s.circuits || typeof s.circuits !== 'object' || !Object.values(s.circuits).every((f) => typeof f === 'function'))) throw new Error('call-guard/start: join({ once: { ledger, circuits: { circuit: ({ args, privateState }) => ({ secret, name }) } } })');
}
/** A new secret for once(). */
export const newOnceSecret = (): Uint8Array => globalThis.crypto.getRandomValues(new Uint8Array(32));

const runtime = () => import('@midnightntwrk/midnight-js-protocol/v9/compact-runtime') as Promise<any>;
const pad = (s: string) => { const b = new TextEncoder().encode(s), out = new Uint8Array(32); if (!b.length || b.length > 32) throw new OnceConfigError(`the name of a request must be 1 to 32 bytes (it has ${b.length})`); out.set(b); return out; };
const bytes = (x: unknown, what: string) => { if (!(x instanceof Uint8Array) || x.length !== 32) throw new OnceConfigError(`${what} must be a Uint8Array of 32 bytes (${x instanceof Uint8Array ? `it has ${x.length}` : `it is ${x === null ? 'null' : typeof x}`})`); return x; };

/** The id that once() in compact/once.compact puts on the ledger. */
export async function onceId(contractAddress: string, { secret, name }: OnceRequest): Promise<Uint8Array> {
  bytes(secret, 'the secret');
  if (secret.every((x) => x === 0)) throw new OnceConfigError('the secret is all zeros, not random bytes');
  const n = typeof name === 'string' ? pad(name) : bytes(name, 'a name that is not text');
  contractAddress = addressOf(contractAddress); if (!/^[0-9a-f]{64}$/.test(contractAddress)) throw new OnceConfigError('contractAddress is not 64 hex digits');
  const r = await runtime();
  return r.persistentHash(new r.CompactTypeVector(4, new r.CompactTypeBytes(32)), [pad('call-guard:once:v1'), Uint8Array.from(contractAddress.match(/../g)!, (x) => parseInt(x, 16)), secret, n]);
}

/** I883: its person pressed "stop" and waits for that to be over: whether another device did it is asked for so long, and no longer. */
const STOPPED_MS = 5_000;
/** Is a request that failed here done, by somebody else? */
type Elsewhere = false | 'sure' | 'unsure';
interface Call { contractAddress: string; privateStateId?: string; circuitId: string; args?: readonly unknown[]; requestId?: string }
interface Deps {
  /** publicDataProvider of the app. */
  data: () => { queryContractState?: (address: string) => Promise<any> } | undefined;
  state: (address: string, privateStateId: string) => Promise<unknown>;
  guard: () => { reconcile(o: { deadlineMs: number }): Promise<SettleResult[]>; resolve(key: string, action: 'drop', seen: { id: string; storedHash?: string }): Promise<unknown>; /** I440: until when the press that ended with this may still ask (performance.now()). */ until?(error: unknown): number | undefined; /** I505, I515: the time of what is read now, in the chain's time and rather too late (ms). (What midnight-js gives with the state does not say of which block it is.) */ chainAt?(): number };
  /** The entry ids of what the journal of this device has of this very request (or may be it), whatever became of it. */
  mine: (c: Call) => Promise<string[]>;
  readMs?: number;
  /** How long after a failed hand-over the ledger is asked again, and how often. */
  settleMs?: number; pollMs?: number;
  /** What was settled here meanwhile, for a press whose answer is not "done elsewhere": it is told after that answer. */
  told?: (rs: SettleResult[]) => void;
}

export function createOnce(d: Deps) {
  const specs = new Map<string, OnceSpec>();
  /** Presses that were told 'done-elsewhere' while their transaction is still open (it can only fail now): entry id -> has no private state (plain), and the id on the ledger it stands for. */
  const lost = new Map<string, { plain: boolean; id: string }>();
  const nameOf = (c: { contractAddress: string; privateStateId?: string }) => JSON.stringify([addressOf(c.contractAddress).toLowerCase(), c.privateStateId ?? null]);
  const requestOf = (c: Call) => { const s = specs.get(nameOf(c)); return s && Object.hasOwn(s.circuits, c.circuitId) ? { s, of: s.circuits[c.circuitId] } : undefined; };

  async function idOf(c: Call, of: OnceSpec['circuits'][string], privateState: unknown): Promise<Uint8Array> {
    let r: OnceRequest;
    // its message can hold what the app put there, so only the kind of it is told
    try { r = await of({ args: c.args ?? [], privateState }); } catch (error) { throw new OnceConfigError(`the function given for circuit "${c.circuitId}" threw ${String((error as Error | undefined)?.name ?? typeof error).slice(0, 40)}`); }
    if (!r || typeof r !== 'object') throw new OnceConfigError(`the function given for circuit "${c.circuitId}" must return { secret, name }`);
    return onceId(c.contractAddress, r);
  }
  const has = (s: OnceSpec, state: unknown, id: Uint8Array): boolean => {
    let x: unknown; try { x = s.ledger(state).onceUsed.member(id); } catch { x = undefined; }
    if (typeof x !== 'boolean') throw new OnceConfigError('ledger(state).onceUsed cannot be read: give the ledger function of this contract, and export { onceUsed } in it');
    return x;
  };
  /** Is the id on the ledger? null: it cannot be told now (never read as "done", and never as a reason not to send). */
  async function used(s: OnceSpec, address: string, id: Uint8Array, ms = Infinity): Promise<boolean | null> {
    let state: unknown, timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const late = new Promise<null>((r) => { timer = setTimeout(() => r(null), Math.min(d.readMs ?? 10_000, ms)); });
      const read = Promise.resolve(d.data()?.queryContractState?.(address)); read.catch(() => {});
      const x = await Promise.race([read, late]);
      if (!x) return null;
      state = x.contractState.deserialize({ v9: (await runtime()).ContractState }).data;
    } catch { return null; } finally { clearTimeout(timer); }
    return has(s, state, id);
  }

  /** I440: what a press that has waited still has for all it asks here. Infinity: it did not wait. */
  const left = (by: number) => Math.max(0, by - performance.now());
  const nap = () => new Promise((r) => setTimeout(r, d.pollMs ?? 1_000));
  /**
   * I366: what this device knows of its own requests by now, once the ledger has shown the id: `own` and every other one of its that is this very request (another tab, one the wallet
   * said it refused). The ledger can be ahead of the list of transactions (two answers of one indexer, or two indexers), so "not on chain" says that it was another device
   * only when it is about a time after the ledger was read; asked until then, a while at the most.
   * sure (I395): each of them has been answered, and none is what the ledger shows. A store that cannot be written, a chain that is behind or an entry that another tab took out answers nothing.
   */
  async function ours(c: Call, by: number, own?: string): Promise<{ rs: SettleResult[]; landed: boolean; sure: boolean }> {
    const ids = new Set((await d.mine(c)).filter((id) => !lost.has(id))); if (own !== undefined) ids.add(own); if (!ids.size) return { rs: [], landed: false, sure: true };
    for (const read = d.guard().chainAt?.() ?? Date.now(), end = Math.min(by, performance.now() + (d.settleMs ?? 30_000)); ;) {
      const rs = await d.guard().reconcile({ deadlineMs: Math.min(20_000, left(by)) }), its = rs.filter((r) => ids.has(r.entry?.id ?? '')), landed = its.some((r) => r.outcome === 'stored');
      const open = its.some((r) => (r.outcome === 'pending' && !(Date.parse(r.chainTime ?? '') >= read)) || (r.outcome === 'busy' && r.entry!.id !== own)); if (landed || !open || performance.now() >= end) return { rs, landed, sure: [...ids].every((id) => { const r = its.find((x) => x.entry!.id === id); return !!r && notIt(r, read); }) };
      await nap();
    }
  }

  /** The chain, asked about a time after `read`, does not have it, or has it without effect. */
  const notIt = (r: SettleResult, read: number) => r.outcome === 'dropped' || (r.outcome === 'pending' && Date.parse(r.chainTime ?? '') >= read) || (r.outcome === 'undecidable' && r.reason === 'fail-fallible');
  /** Another request of this device wrote the id: then that is told, and nothing says "another device" (false). */
  const found = async (c: Call, by: number): Promise<Elsewhere> => { const x = await ours(c, by).catch(() => null); if (!x) return 'unsure'; if (x.landed) setTimeout(() => d.told?.(x.rs), 0); return x.landed ? false : x.sure ? 'sure' : 'unsure'; };

  return {
    /** The same press once more, after this page saw it lost: its open record would be handed over again first, for nothing. */
    async again(c: Call): Promise<boolean> {
      const w = lost.size ? requestOf(c) : undefined; if (!w) return false;
      const id = String(await idOf(c, w.of, c.privateStateId === undefined ? undefined : await d.state(c.contractAddress, c.privateStateId))); return [...lost.values()].some((x) => x.id === id);
    },
    /** I908: this very request is on the ledger, whoever did it. false: it is not, it has no such id, or it cannot be told now. */
    async done(c: Call): Promise<boolean> {
      const w = requestOf(c); if (!w) return false;
      return await used(w.s, c.contractAddress, await idOf(c, w.of, c.privateStateId === undefined ? undefined : await d.state(c.contractAddress, c.privateStateId))) === true;
    },
    lost: (id: string | undefined) => (id === undefined ? undefined : lost.get(id)?.plain),
    /** I516: this device has found it on the chain after all: it was its own, and the next press hears that. */
    landed: (id: string | undefined) => { if (id !== undefined) lost.delete(id); },
    add(c: { contractAddress: string; privateStateId?: string }, s: OnceSpec | undefined) { if (s) specs.set(nameOf(c), s); else specs.delete(nameOf(c)); },
    /** The SDK as the guard of the calls gets it: a circuit with once() is looked up on the ledger before it is built, so before it is proved. */
    sdk: (sdk: Sdk): Sdk => ({
      ...sdk,
      async createUnprovenCallTx(p, o) {
        const w = requestOf(o); if (!w) return sdk.createUnprovenCallTx(p, o);
        const id = await idOf(o, w.of, o.privateStateId === undefined ? undefined : await d.state(o.contractAddress, o.privateStateId));
        if (await used(w.s, o.contractAddress, id) === true) throw new OnceUsedError();
        const made: any = await sdk.createUnprovenCallTx(p, o); // stopped by the assert (done meanwhile, perhaps)? elsewhere() reads the ledger again
        // the circuit has just run here: an id it did not write is not the one it is asked about, and no page would ever be told "done"
        const next = made?.public?.nextContractState;
        if (typeof next === 'object' && next !== null && !has(w.s, next, id)) throw new OnceConfigError(`circuit "${o.circuitId}" did not write the id of the secret and name given for it`);
        return made;
      },
    }),
    /**
     * A press that failed: is this very request done, by somebody else? Then what is left of this press here is over. False: what the error says stands
     * (also when the ledger cannot be read, or the transaction of this device landed or may have: its own result then follows, I50).
     * 'unsure': it is done, and whether it was this device that did it could not be told now (I395).
     */
    async elsewhere(c: Call, error: unknown): Promise<Elsewhere> {
      const w = requestOf(c), by = error instanceof CallCancelledError ? performance.now() + STOPPED_MS : Math.max(d.guard().until?.(error) ?? Infinity, performance.now() + 1_000) /* (a moment always, for all of it together) */; if (!w) return false;
      for (let x = error as { name?: unknown; cause?: unknown } | undefined, i = 0; x && typeof x === 'object' && i < 5; x = x.cause as typeof x, i++) { if (x instanceof OnceUsedError) return found(c, by); if (x instanceof OnceConfigError) return false; }
      if (error instanceof InvariantError || error instanceof RefusedCallLandedError) return false;
      let own: string | undefined; // the entry of this request that was handed over, if there is one
      if (error instanceof PendingCallError) { if (error.settled?.outcome === 'stored') return false; if (error.settled?.sameRequest !== false) own = error.entry.id; }
      else if (error instanceof CallNotStoredError) { if (!['pending', 'undecidable', 'dropped'].includes(error.outcome)) return false; if (error.outcome !== 'dropped') own = error.entry.id; }
      else if (wasRefused(error)) own = (error as { refusedEntry?: { id?: string } }).refusedEntry?.id;
      const id = await idOf(c, w.of, c.privateStateId === undefined ? undefined : await d.state(c.contractAddress, c.privateStateId));
      let done = await used(w.s, c.contractAddress, id, left(by));
      // Of two devices at once the node refuses the second at its door, long before the first one's block is to be seen
      // (devnet: 13 s): so after a failed hand-over the ledger is asked for a while
      if (error instanceof CallNotStoredError && error.outcome === 'pending' && error.cause !== undefined) {
        for (const end = Math.min(by, performance.now() + (d.settleMs ?? 30_000)); done !== true && performance.now() < end;) { await nap(); done = await used(w.s, c.contractAddress, id, left(end)); }
      }
      if (done !== true) return false;
      if (own === undefined) return found(c, by);
      // Is it this device's own transaction that wrote it? Asked after the ledger was: one that wrote it shows by now
      const { rs, landed, sure } = await ours(c, by, own), r = rs.find((x) => x.entry?.id === own); if (landed) { setTimeout(() => d.told?.(rs), 0); return false; }
      if (r?.outcome === 'pending' && !sure) return false; // I395: it is looked for on, and its row says what became of it
      if (r?.outcome === 'pending' || r?.outcome === 'dropped') { if (!sure) return 'unsure'; lost.set(own, { plain: c.privateStateId === undefined, id: String(id) }); return 'sure'; }
      if (r?.outcome !== 'undecidable' || r.reason !== 'fail-fallible') { setTimeout(() => d.told?.(rs), 0); return false; }
      // in a block, and refused by the contract: nothing of it is on the ledger, so its record goes and the stored state stays
      await d.guard().resolve(r.key, 'drop', { id: own, storedHash: r.storedHash });
      return sure ? 'sure' : 'unsure';
    },
  };
}
