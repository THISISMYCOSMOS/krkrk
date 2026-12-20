// flow: safe "다시 하기" on top of call-guard (FINAL-PLAN 3 ②, MASTER-PLAN C7 / M3).
//
// What it does: call(options) sends through guard.callTx (never around it: B1 self-heal settles an earlier entry of the
// same private state first), classifies whatever comes back (flow/classify.ts), and
//   retry -> sends again through guard.callTx, at most maxRetries times per drive (I35: only after "not sent"/"dropped");
//   wait  -> sends nothing, sleeps retryAfterMs, asks guard.reconcile(), classifies that row (at most maxWaits times);
//   human -> stops; the app shows it and a person decides (resolve / discard / top-up / switch account).
//
// The intent: one per private state (key), written to an IntentStore before the first send and removed once done.
// After a restart, resume(key) asks reconcile() first. When the journal no longer holds an entry for the key, the
// stored private state answers it: moved away from the state the intent started on -> done (the guard stores a call's
// next state only once it landed, one open call per private state); still the same -> nothing of it landed or can land
// (the guard removes an entry only when stored, proven dropped, or never handed over) -> retry. An operator's
// discard({ force }) is the one way around that; flow never calls it.
//
// It stores no indexer id or cursor (CONTRACTS 0.9), no private state, only its hash (as the journal's prevHash).
import { keyOf, stateHash, assertJournalable } from '../src/index.ts';
import type { CallResult, SettleResult } from '../src/index.ts';
import { classifyError, classifyResult, type Decision } from './classify.ts';

/** What flow needs from a call-guard (createCallGuard / browser createCallGuard): public members only. */
export interface GuardLike {
  callTx(options: any): Promise<CallResult>;
  reconcile(o?: { deadlineMs?: number; signal?: AbortSignal }): Promise<SettleResult[]>;
}

export interface Intent {
  key: string;
  contractAddress: string; privateStateId: string; circuitId: string;
  args?: unknown;
  /** H(stored private state) when the intent began: 'absent' for none (CONTRACTS 0.4). */
  startHash: string;
  /** A person was asked (human verdict): resume() no longer sends by itself; retry(key) or abandon(key). */
  human?: boolean;
  createdAt: string;
}
/** Where intents survive a restart (the app's durable store). Values must round-trip `args` exactly. */
export interface IntentStore {
  get(key: string): Promise<Intent | null | undefined>;
  set(key: string, intent: Intent): Promise<void>;
  delete(key: string): Promise<void>;
}
export class MemoryIntentStore implements IntentStore {
  readonly m = new Map<string, Intent>();
  async get(k: string) { const i = this.m.get(k); return i ? { ...i } : null; }
  async set(k: string, i: Intent) { this.m.set(k, { ...i }); }
  async delete(k: string) { this.m.delete(k); }
}

export type FlowStatus =
  | 'done'      // stored (result present when this drive's callTx returned it)
  | 'not-sent'  // safe to send again (I35) but this drive's retries are used up: show "다시 하기" -> retry(key)
  | 'wait'      // may still land: nothing sent; resume(key) later or let guard.watch() settle it
  | 'human'     // a person decides (decision.row says what)
  | 'open'      // call(): another intent on this private state is not finished: resume(key) it first
  | 'none';     // resume()/retry(): no intent for this key

export interface FlowResult { status: FlowStatus; key: string; decision?: Decision; result?: CallResult; sends: number }

export type FlowStep =
  | { kind: 'send'; key: string; n: number }
  | { kind: 'decision'; key: string; from: 'callTx' | 'reconcile' | 'no-entry'; decision: Decision }
  | { kind: 'sleep'; key: string; ms: number };

export interface FlowOptions {
  guard: GuardLike;
  /** The guard's scope (GuardOptions.scope), so flow names the same journal key. */
  scope?: string;
  /** Reads the stored private state (the app's privateStateProvider; forContract(address) when it has one). */
  readState(contractAddress: string, privateStateId: string): Promise<unknown>;
  intents?: IntentStore;
  /** Sends again after "not sent" / "dropped", per drive (call, resume, retry). Default 2. */
  maxRetries?: number;
  /** reconcile() rounds after a wait verdict, per drive. Default 3. */
  maxWaits?: number;
  /** Clamp for a wait (default 1 s .. 30 s; a longer pending returns 'wait' for guard.watch() / a later resume). */
  minWaitMs?: number; maxWaitMs?: number;
  /** Wait used when the guard gave no retryAfterMs (offline, busy, unknown). Default 5 s. */
  defaultWaitMs?: number;
  /** Default setTimeout. */
  sleep?(ms: number): Promise<void>;
  onStep?(s: FlowStep): void;
}

const ABSENT = 'absent';
/** CONTRACTS 0.4 H(S): null/undefined -> 'absent', outside I26 -> null here (not comparable: flow decides nothing). */
function hashOf(s: unknown): string | null {
  if (s === null || s === undefined) return ABSENT;
  try { assertJournalable(s, 'stored private state'); return stateHash(s); } catch { return null; }
}

export class FlowError extends Error { constructor(m: string, o?: { cause?: unknown }) { super(m, o); this.name = 'FlowError'; } }

export function createFlow(o: FlowOptions) {
  const guard = o.guard;
  const intents = o.intents ?? new MemoryIntentStore();
  const maxRetries = o.maxRetries ?? 2;
  const maxWaits = o.maxWaits ?? 3;
  const minWait = o.minWaitMs ?? 1_000;
  const maxWait = o.maxWaitMs ?? 30_000;
  const defWait = o.defaultWaitMs ?? 5_000;
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const step = (s: FlowStep) => { try { o.onStep?.(s); } catch { /* a log handler never breaks a call */ } };
  for (const [n, v] of [['maxRetries', maxRetries], ['maxWaits', maxWaits]] as const) if (!Number.isInteger(v) || v < 0) throw new FlowError(`flow: ${n} must be an integer >= 0`);

  // one drive per key at a time in this process (the guard's lock covers other tabs / processes)
  const running = new Map<string, Promise<unknown>>();
  function serial<T>(key: string, f: () => Promise<T>): Promise<T> {
    const prev = running.get(key) ?? Promise.resolve();
    const next = prev.then(f, f);
    const tail = next.catch(() => {});
    running.set(key, tail);
    tail.then(() => { if (running.get(key) === tail) running.delete(key); });
    return next;
  }

  const keyFor = (contractAddress: string, privateStateId: string) => keyOf(contractAddress.toLowerCase(), privateStateId, o.scope);

  /** The journal holds nothing for the key: the stored state says whether the intent landed (see head comment). */
  async function noEntry(it: Intent): Promise<Decision> {
    let h: string | null;
    try { h = hashOf(await o.readState(it.contractAddress, it.privateStateId)); }
    catch { return { verdict: 'wait', row: 'offline', state: 'offline' }; }
    if (h === null) return { verdict: 'human', row: 'needs-decision.not-comparable', state: 'needs-decision', reason: 'not-comparable' };
    if (h !== it.startHash) return { verdict: 'done', row: 'done.no-entry', state: 'done', reason: 'no-entry' };
    return { verdict: 'retry', row: 'not-sent.no-entry', state: 'not-sent', reason: 'no-entry' };
  }

  async function check(it: Intent): Promise<Decision> {
    let rows: SettleResult[];
    try { rows = await guard.reconcile({ deadlineMs: maxWait }); }
    catch (e) { return classifyError(e); } // InvariantError -> halted; the journal did not list -> wait
    const mine = rows.find((r) => r.key === it.key);
    const d = mine ? classifyResult(mine) : await noEntry(it);
    step({ kind: 'decision', key: it.key, from: mine ? 'reconcile' : 'no-entry', decision: d });
    return d;
  }

  async function drive(it: Intent, first: 'send' | 'check', allowSend: boolean): Promise<FlowResult> {
    let sends = 0, waits = 0;
    const budget = (first === 'send' ? 1 : 0) + maxRetries; // sends this drive may make
    let mode = first;
    let last: Decision | undefined;
    for (;;) {
      let d: Decision;
      if (mode === 'send') {
        sends++;
        step({ kind: 'send', key: it.key, n: sends });
        try {
          const result = await guard.callTx({ contractAddress: it.contractAddress.toLowerCase(), privateStateId: it.privateStateId, circuitId: it.circuitId, ...(it.args !== undefined ? { args: it.args } : {}) });
          await intents.delete(it.key);
          return { status: 'done', key: it.key, result, sends };
        } catch (e) {
          d = classifyError(e);
          step({ kind: 'decision', key: it.key, from: 'callTx', decision: d });
        }
      } else d = await check(it);
      last = d;
      switch (d.verdict) {
        case 'done': await intents.delete(it.key); return { status: 'done', key: it.key, decision: d, sends };
        case 'human': await intents.set(it.key, { ...it, human: true }); return { status: 'human', key: it.key, decision: d, sends };
        case 'retry':
          if (!allowSend) { await intents.set(it.key, { ...it, human: true }); return { status: 'human', key: it.key, decision: d, sends }; }
          if (sends >= budget) return { status: 'not-sent', key: it.key, decision: d, sends };
          mode = 'send'; continue;
        case 'wait': {
          if (waits >= maxWaits) return { status: 'wait', key: it.key, decision: last, sends };
          waits++;
          const ms = Math.min(maxWait, Math.max(minWait, d.retryAfterMs ?? defWait));
          step({ kind: 'sleep', key: it.key, ms });
          await sleep(ms);
          mode = 'check'; continue;
        }
      }
    }
  }

  return {
    /** Starts one intent (the person pressed the button) and drives it. Same options as guard.callTx. */
    call(options: { contractAddress: string; privateStateId: string; circuitId: string; args?: unknown }): Promise<FlowResult> {
      if (!options?.privateStateId || !options.contractAddress || !options.circuitId) throw new FlowError('flow: call needs contractAddress, privateStateId and circuitId');
      const key = keyFor(options.contractAddress, options.privateStateId);
      return serial(key, async () => {
        if (await intents.get(key)) return { status: 'open', key, sends: 0 } satisfies FlowResult;
        const h = hashOf(await o.readState(options.contractAddress, options.privateStateId)); // throws: nothing written or sent
        if (h === null) return { status: 'human', key, sends: 0, decision: { verdict: 'human', row: 'needs-decision.not-comparable', state: 'needs-decision', reason: 'not-comparable' } } satisfies FlowResult;
        const it: Intent = { key, contractAddress: options.contractAddress, privateStateId: options.privateStateId, circuitId: options.circuitId, startHash: h, createdAt: new Date().toISOString(), ...(options.args !== undefined ? { args: options.args } : {}) };
        await intents.set(key, it);
        return drive(it, 'send', true);
      });
    },
    /** After a restart or a 'wait': reconcile() first, then as the table says. Sends by itself only if no person was asked. */
    resume(key: string): Promise<FlowResult> {
      return serial(key, async () => {
        const it = await intents.get(key);
        if (!it) return { status: 'none', key, sends: 0 } satisfies FlowResult;
        return drive(it, 'check', !it.human);
      });
    },
    /** The person pressed "다시 하기": the same as resume(), and it may send after a person was asked, still only under I35. */
    retry(key: string): Promise<FlowResult> {
      return serial(key, async () => {
        const it = await intents.get(key);
        if (!it) return { status: 'none', key, sends: 0 } satisfies FlowResult;
        const clear = { ...it }; delete clear.human;
        await intents.set(key, clear);
        return drive(clear, 'check', true);
      });
    },
    /** The person gives the intent up (nothing is sent or discarded in call-guard). */
    async abandon(key: string): Promise<void> { await serial(key, () => intents.delete(key)); },
    pending: (key: string) => intents.get(key),
    keyFor,
  };
}
export type Flow = ReturnType<typeof createFlow>;
