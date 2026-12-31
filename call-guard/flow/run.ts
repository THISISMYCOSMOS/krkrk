// flow: safe "다시 하기" on top of call-guard (FINAL-PLAN 3 ②, MASTER-PLAN C7 / M3).
//
// What it does: call(options) sends through guard.callTx (never around it: B1 self-heal settles an earlier entry of the
// same private state first), classifies whatever comes back (flow/classify.ts), and
//   retry -> sends again through guard.callTx, at most maxRetries times per drive (I35: only after "not sent"/"dropped");
//   wait  -> sends nothing, sleeps retryAfterMs, asks guard.reconcile(), classifies that row (at most maxWaits times);
//   human -> stops; the app shows it and a person decides (resolve / discard / top-up / switch account).
//
// The intent: one per private state (key), written to an IntentStore before the first send and removed once done.
// Before every callTx the intent is marked sent: 'maybe'; flow marks it sent: 'no' only on positive evidence that the
// send did not reach the chain and cannot land: callTx threw what the guard marks "not sent" (wasNotSent, I35;
// PendingCallError included), or the guard proved THIS intent's entry `dropped` (CallNotStoredError, or a reconcile()
// row of that entry).
//
// Whose row is it (REPORT 2026-12-22 §2 가/다): a reconcile() row is this intent's only when its entry id is the one the
// intent recorded for its last send. flow records it from the guard's own events of that send ('journal' when the entry
// is built, before proving; 'beforeSubmit' / 'submitted' with the tx ids: the app passes them in with
// createCallGuard({ onEvent: (e) => flow.onEvent(e) })) and from a CallNotStoredError of that send. Not by time: an entry
// journaled after the intent may be another call's (a direct guard.callTx for another circuit, or another tab's), so
// its `dropped` is no evidence for this send and its `stored` is no "done" for it. A row of an entry the intent did not
// record that is gone (stored / dropped) is read as "no entry left" (below).
// When the journal holds no entry of this intent, flow cannot tell by itself what happened to a 'maybe' send: another
// reconcile()/watch() may have stored it (a circuit that keeps the private state leaves no trace in it, adversarial
// E2E f1) or a call of another tab may have moved the state (f5). So:
//   sent 'no'    -> nothing of it is on the chain -> retry (not-sent.no-entry);
//   sent 'maybe' -> a person decides (needs-decision.no-entry); flow neither sends nor says done.
// A refused send of this intent that landed (done.refused-landed) ends the intent; the guard keeps that entry as a marker
// until it is acknowledged (ACCEPTANCE-RC3 #1), so flow acknowledges it once the intent is done: the next intent on this
// private state is a new action and must not be stopped by it. A marker flow did not record is left for a person.
// 'done' comes only from what flow saw itself: callTx's value or a `stored` row of the entry the intent recorded.
// "Not sent" after flow saw the send handed over (its beforeSubmit / submitted event) is no evidence either: flow waits
// for reconcile() (checking.handed-over) and keeps 'maybe' (a wallet that refuses after relaying, REPORT §1).
//
// A wallet refusal (I35 S8, WalletRefusedError: the wallet said "refused" at submit; the guard keeps the entry until
// TTL + margin because a wallet may relay first) stops the drive for a person (not-sent.wallet-refused; flow never
// re-prompts the wallet by itself) and is no evidence of "not sent" (wasNotSent is false, wasRefused true): the intent stays 'maybe' and records the entry as
// one of its refusedIds. retry(key) then sends only through guard.callTx, which asks the chain about that entry first:
// landed -> RefusedCallLandedError -> done.refused-landed (this intent's refused entry; another call's is a person's),
// still not on chain -> moved aside and the new call goes, a double landing later -> a person (double-landing).
//
// One driver per intent (REPORT §2 나): tabs that share the intent store would each resume the same intent and send it
// twice. Every drive (call / resume / retry) first claims the intent: a Web Lock named after the key where the platform
// has one (navigator.locks: released when the tab dies), otherwise a lease in the intent written with the store's
// atomic compareAndSet (renewed while the drive runs; a crashed holder's lease runs out after claimMs). Every later
// write of the drive is a compareAndSet on the revision it holds, so a holder that lost its claim (frozen past its lease)
// cannot even mark the intent 'maybe', and flow never sends without that write. A tab that finds the intent claimed
// gets status 'claimed' and sends nothing. A store with neither (plain get/set/delete, no Web Locks) is one-process
// only: flow then serializes drives inside this flow instance only (claimMode 'none').
// An operator's discard({ force }) is the one way around the guard; flow never calls it.
//
// It stores no indexer id or cursor (CONTRACTS 0.9), no private state, only its hash (as the journal's prevHash), and
// the journal entry id / tx ids of its last send.
// Imports only call-guard's ./browser public entry (no node: modules), so './flow' bundles for the browser too; the
// functions used are the same ones '.' exports.
import { keyOf, stateHash, assertJournalable, wasNotSent, wasRefused } from '../src/browser.ts';
import type { CallResult, SettleResult } from '../src/browser.ts';
import { classifyError, classifyResult, type Decision } from './classify.ts';

/** What flow needs from a call-guard (createCallGuard / browser createCallGuard): public members only. */
export interface GuardLike {
  callTx(options: any): Promise<CallResult>;
  reconcile(o?: { deadlineMs?: number; signal?: AbortSignal }): Promise<SettleResult[]>;
  /** ACCEPTANCE-RC3 #1: clears the marker of a refused send that landed, once its intent is done. */
  acknowledge?(key: string, seen: { id: string }): Promise<unknown>;
}

/** What flow reads of a guard event (GuardEvent of call-guard; pass every event to flow.onEvent). */
export interface FlowGuardEvent { kind: string; entry?: { key?: string; id?: string; createdAt?: string; txIds?: readonly string[] } }

export interface Intent {
  key: string;
  contractAddress: string; privateStateId: string; circuitId: string;
  args?: unknown;
  /**
   * H(stored private state) when the intent began: 'absent' for none (CONTRACTS 0.4). For the person deciding only:
   * an unchanged (or changed) state is no evidence of whether the call landed (adversarial E2E f1 / f5).
   */
  startHash: string;
  /** A person was asked (human verdict): resume() no longer sends by itself; retry(key) or abandon(key). */
  human?: boolean;
  /**
   * The last send: 'maybe' from just before callTx until flow sees an answer; 'no' once flow saw positive evidence
   * that it did not reach the chain (wasNotSent / proven dropped). Absent (an intent of an older flow) = 'maybe'.
   */
  sent?: 'maybe' | 'no';
  /**
   * The journal entry of the last send, as the guard named it (its events, or CallNotStoredError.entry). Only a
   * reconcile() row of this entry speaks for the intent (REPORT §2 가/다). Absent: none recorded (the send never got
   * an entry, the app did not pass guard events in, or an intent of an older flow): then no row is this intent's.
   */
  entryId?: string;
  /** That entry's tx ids (beforeSubmit / submitted), for the person deciding. */
  txIds?: string[];
  /**
   * I35 S8: entries of this intent's sends that the wallet said it refused (WalletRefusedError.refusedEntry). Kept across
   * sends: such an entry may still land until TTL + margin (the guard keeps it, and moves it aside when the next send
   * goes). Its landing is this intent's (RefusedCallLandedError -> done), its double landing a person's.
   */
  refusedIds?: string[];
  /** Intent id (random): with rev, what compareAndSet compares. Absent in an intent of an older flow. */
  id?: string;
  /** Revision: +1 on every write by flow. */
  rev?: number;
  /** compareAndSet stores: the drive holding the intent, until its lease runs out (ISO, the holder's clock). */
  claim?: { by: string; until: string };
  createdAt: string;
}
/** Where intents survive a restart (the app's durable store). Values must round-trip `args` exactly. */
export interface IntentStore {
  get(key: string): Promise<Intent | null | undefined>;
  set(key: string, intent: Intent): Promise<void>;
  delete(key: string): Promise<void>;
  /**
   * Atomic compare-and-set (REPORT §2 나): if the stored intent is `expected` (same `id` and `rev`; `null`: none stored),
   * store `next` (`null`: delete) and resolve true; else change nothing and resolve false. Needed to share the store
   * between tabs or processes when there are no Web Locks (e.g. an IndexedDB readwrite transaction, an SQL
   * `UPDATE … WHERE id = ? AND rev = ?`). Without it, and without Web Locks, sharing the store is not safe.
   */
  compareAndSet?(key: string, expected: Intent | null, next: Intent | null): Promise<boolean>;
}
const sameIntent = (a: Intent, b: Intent) => a.id === b.id && (a.rev ?? 0) === (b.rev ?? 0);
export class MemoryIntentStore implements IntentStore {
  readonly m = new Map<string, Intent>();
  async get(k: string) { const i = this.m.get(k); return i ? { ...i } : null; }
  async set(k: string, i: Intent) { this.m.set(k, { ...i }); }
  async delete(k: string) { this.m.delete(k); }
  async compareAndSet(k: string, expected: Intent | null, next: Intent | null) {
    const cur = this.m.get(k);
    if (expected === null ? cur !== undefined : cur === undefined || !sameIntent(cur, expected)) return false;
    if (next) this.m.set(k, { ...next }); else this.m.delete(k);
    return true;
  }
}

/** The part of the Web Locks API flow uses (navigator.locks). */
export interface LockManagerLike {
  request<T>(name: string, options: { ifAvailable: true }, cb: (lock: unknown) => Promise<T> | T): Promise<T>;
}

export type FlowStatus =
  | 'done'      // stored (result present when this drive's callTx returned it)
  | 'not-sent'  // safe to send again (I35) but this drive's retries are used up: show "다시 하기" -> retry(key)
  | 'wait'      // may still land: nothing sent; resume(key) later or let guard.watch() settle it
  | 'human'     // a person decides (decision.row says what)
  | 'open'      // call(): another intent on this private state is not finished: resume(key) it first
  | 'claimed'   // another tab / process is driving this intent now (or took it over): nothing (more) sent here; look later
  | 'none';     // resume()/retry(): no intent for this key

export interface FlowResult {
  status: FlowStatus; key: string; decision?: Decision; result?: CallResult; sends: number;
  /** 'claimed' under a compareAndSet lease: when the other holder's lease runs out (ms from now). */
  retryAfterMs?: number;
}

export type FlowStep =
  | { kind: 'send'; key: string; n: number }
  | { kind: 'decision'; key: string; from: 'callTx' | 'reconcile' | 'no-entry'; decision: Decision }
  | { kind: 'sleep'; key: string; ms: number }
  | { kind: 'claimed'; key: string; by: 'web-lock' | 'lease' | 'lost' };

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
  /** Web Locks for the claim. Default globalThis.navigator.locks when there is one; false: do not use them. */
  locks?: LockManagerLike | false;
  /** compareAndSet lease (no Web Locks): how long a claim lasts unless renewed (renewed every claimMs / 3). Default 30 s. */
  claimMs?: number;
  /** Clock for leases (tests). Default Date.now. */
  now?(): number;
}

const ABSENT = 'absent';
/** CONTRACTS 0.4 H(S): null/undefined -> 'absent', outside I26 -> null here (not comparable: flow decides nothing). */
function hashOf(s: unknown): string | null {
  if (s === null || s === undefined) return ABSENT;
  try { assertJournalable(s, 'stored private state'); return stateHash(s); } catch { return null; }
}
const isObj = (x: unknown): x is Record<string, any> => typeof x === 'object' && x !== null;
/** I35 S8: callTx threw WalletRefusedError (the wallet said it refused at submit; its entry is kept as refusedEntry). */
const walletRefusal = (e: unknown): e is { refusedEntry: { id: string; txIds?: readonly string[] } } =>
  isObj(e) && (wasRefused(e) || e.name === 'WalletRefusedError') && isObj(e.refusedEntry) && typeof e.refusedEntry.id === 'string';
/**
 * The entry a callTx error names as its own: CallNotStoredError (handed over, not stored), or WalletRefusedError's kept
 * entry (S8: the wallet may have relayed it). Never a PendingCallError's.
 */
/** I110: the node refused it, and its entry is marked refused, as a wallet refusal is. */
const nodeRefusal = (e: unknown): boolean => isObj(e) && e.reason === 'node-refused' && isObj(e.entry) && !!e.entry.refused;
function ownEntry(e: unknown): { id: string; txIds?: string[] } | undefined {
  if (walletRefusal(e)) return { id: e.refusedEntry.id, ...(Array.isArray(e.refusedEntry.txIds) ? { txIds: e.refusedEntry.txIds.map(String) } : {}) };
  if (!isObj(e) || wasNotSent(e) || typeof e.outcome !== 'string' || typeof e.journal !== 'string' || !isObj(e.entry) || typeof e.entry.id !== 'string') return undefined;
  return { id: e.entry.id, ...(Array.isArray(e.entry.txIds) ? { txIds: e.entry.txIds.map(String) } : {}) };
}
const uuid = () => globalThis.crypto.randomUUID();

export class FlowError extends Error { constructor(m: string, o?: { cause?: unknown }) { super(m, o); this.name = 'FlowError'; } }

/** A drive's hold on its intent: every write goes through put() in order, as a compareAndSet when the store has one. */
interface Hold { key: string; it: Intent; lost: boolean; gone: boolean; q: Promise<unknown>; timer?: ReturnType<typeof setInterval> }
/** The send in flight for a key (attributes guard events to it). */
interface Send { h: Hold; startedMs: number; entryId?: string; ambiguous?: boolean; handed?: boolean }

export function createFlow(o: FlowOptions) {
  const guard = o.guard;
  const intents = o.intents ?? new MemoryIntentStore();
  const maxRetries = o.maxRetries ?? 2;
  const maxWaits = o.maxWaits ?? 3;
  const minWait = o.minWaitMs ?? 1_000;
  const maxWait = o.maxWaitMs ?? 30_000;
  const defWait = o.defaultWaitMs ?? 5_000;
  const claimMs = o.claimMs ?? 30_000;
  const now = o.now ?? Date.now;
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const step = (s: FlowStep) => { try { o.onStep?.(s); } catch { /* a log handler never breaks a call */ } };
  for (const [n, v] of [['maxRetries', maxRetries], ['maxWaits', maxWaits]] as const) if (!Number.isInteger(v) || v < 0) throw new FlowError(`flow: ${n} must be an integer >= 0`);
  if (!(claimMs > 0)) throw new FlowError('flow: claimMs must be > 0');
  const locks: LockManagerLike | undefined = o.locks === false ? undefined : (o.locks ?? (globalThis as any).navigator?.locks);
  const cas = typeof intents.compareAndSet === 'function';
  const lease = cas && !locks; // Web Locks end with the tab; a compareAndSet claim needs a lease
  const claimMode: 'web-locks' | 'compare-and-set' | 'none' = locks ? 'web-locks' : cas ? 'compare-and-set' : 'none';
  const me = uuid(); // this flow instance as a lease holder

  // one drive per key at a time in this process (the claim covers other tabs / processes)
  const running = new Map<string, Promise<unknown>>();
  function serial<T>(key: string, f: () => Promise<T>): Promise<T> {
    const prev = running.get(key) ?? Promise.resolve();
    const next = prev.then(f, f);
    const tail = next.catch(() => {});
    running.set(key, tail);
    tail.then(() => { if (running.get(key) === tail) running.delete(key); });
    return next;
  }
  /** Web Locks: the whole drive under the key's lock, or 'claimed' at once if another tab holds it. */
  function exclusive(key: string, f: () => Promise<FlowResult>): Promise<FlowResult> {
    if (!locks) return f();
    return locks.request(`call-guard-flow:${key}`, { ifAvailable: true }, (l) => {
      if (l) return f();
      step({ kind: 'claimed', key, by: 'web-lock' });
      return { status: 'claimed', key, sends: 0 } satisfies FlowResult;
    });
  }

  const keyFor = (contractAddress: string, privateStateId: string) => keyOf(contractAddress.toLowerCase(), privateStateId, o.scope);
  const until = () => new Date(now() + claimMs).toISOString();
  const claimOf = (it: Intent) => (lease ? { ...it, claim: { by: me, until: until() } } : it);

  /** Writes the next intent (or deletes it) in order; false when the claim was lost (someone else wrote it). */
  function put(h: Hold, f: ((cur: Intent) => Intent) | null, release = false): Promise<boolean> {
    const run = async (): Promise<boolean> => {
      if (h.lost || h.gone) return false;
      const bump = f ? { ...f(h.it), rev: (h.it.rev ?? 0) + 1 } : null;
      const next = bump && !release ? claimOf(bump) : bump;
      if (cas) { if (!(await intents.compareAndSet!(h.key, h.it, next))) { h.lost = true; return false; } }
      else if (next) await intents.set(h.key, next); else await intents.delete(h.key);
      if (next) h.it = next; else h.gone = true;
      return true;
    };
    const p = h.q.then(run, run);
    h.q = p.catch(() => {});
    return p;
  }
  /** Claims an existing intent for a drive. */
  async function begin(key: string): Promise<Hold | FlowResult> {
    for (let i = 0; i < 4; i++) {
      const cur = await intents.get(key);
      if (!cur) return { status: 'none', key, sends: 0 };
      const h: Hold = { key, it: cur, lost: false, gone: false, q: Promise.resolve() };
      if (!cas) return h;
      const left = cur.claim && cur.claim.by !== me ? Date.parse(cur.claim.until) - now() : NaN;
      if (lease && left > 0) { step({ kind: 'claimed', key, by: 'lease' }); return { status: 'claimed', key, sends: 0, retryAfterMs: left }; }
      if (await put(h, (c) => c)) return h;
    }
    step({ kind: 'claimed', key, by: 'lease' });
    return { status: 'claimed', key, sends: 0 };
  }
  function renewing(h: Hold) {
    if (!lease) return;
    h.timer = setInterval(() => { void put(h, (c) => c).catch(() => {}); }, Math.max(1, Math.floor(claimMs / 3)));
    (h.timer as any).unref?.();
  }
  async function end(h: Hold) {
    if (h.timer) clearInterval(h.timer);
    await h.q;
    if (lease && !h.lost && !h.gone) await put(h, (c) => { const n = { ...c }; delete n.claim; return n; }, true).catch(() => {});
  }
  /** Done: the intent goes, even if the claim was lost meanwhile (done is final; a later holder's write then fails). */
  async function finish(h: Hold) {
    if (await put(h, null)) return;
    if (h.gone || !cas) return;
    for (let i = 0; i < 4; i++) {
      const cur = await intents.get(h.key);
      if (!cur || cur.id !== h.it.id || cur.createdAt !== h.it.createdAt) return; // gone, or another intent now
      if (await intents.compareAndSet!(h.key, cur, null)) return;
    }
  }
  async function held(key: string, f: (h: Hold) => Promise<FlowResult>): Promise<FlowResult> {
    const h = await begin(key);
    if (!('it' in h)) return h;
    renewing(h);
    try { return await f(h); } finally { await end(h); }
  }

  // guard events of the send in flight (REPORT §2 가): they name its journal entry before the bytes leave
  const active = new Map<string, Send>();
  function onEvent(e: FlowGuardEvent) {
    try {
      if (e?.kind !== 'journal' && e?.kind !== 'beforeSubmit' && e?.kind !== 'submitted') return;
      const en = e.entry, s = en?.key !== undefined ? active.get(en.key) : undefined;
      if (!s || typeof en?.id !== 'string') return;
      // an entry journaled before this send began is an earlier call's (B1 settles it first)
      if (!(Date.parse(en.createdAt ?? '') >= s.startedMs)) return;
      if (s.entryId !== undefined && s.entryId !== en.id) s.ambiguous = true; // two entries in one send: name none
      s.entryId ??= en.id;
      if (e.kind !== 'journal') s.handed = true; // durable 'submitting': the bytes go to the node next
      const id = s.ambiguous ? undefined : en.id, txIds = !s.ambiguous && en.txIds?.length ? en.txIds.map(String) : undefined;
      void put(s.h, (c) => { const n = { ...c }; delete n.entryId; delete n.txIds; return { ...n, ...(id ? { entryId: id } : {}), ...(txIds ? { txIds } : {}) }; }).catch(() => {});
    } catch { /* an event handler never breaks the guard's call */ }
  }

  /**
   * No entry of this intent in the journal. Neither the empty journal nor the stored state is evidence (see head
   * comment): only what flow recorded of its own last send is.
   */
  function noEntry(it: Intent): Decision {
    if (it.sent === 'no') return { verdict: 'retry', row: 'not-sent.no-entry', state: 'not-sent', reason: 'no-entry' };
    return { verdict: 'human', row: 'needs-decision.no-entry', state: 'needs-decision', reason: 'no-entry' };
  }

  /** Best effort: a marker left behind only stops the next intent for a person (refused-landed-other), never sends twice. */
  async function acknowledge(m: { key: string; id: string } | undefined) {
    for (let i = 0; m && guard.acknowledge && i < 3; i++) {
      try { await guard.acknowledge(m.key, { id: m.id }); return; } catch { await sleep(minWait); } // busy: another tab holds the private state
    }
  }

  async function check(it: Intent): Promise<{ d: Decision; mine: boolean; landed?: { key: string; id: string } }> {
    let rows: SettleResult[];
    try { rows = await guard.reconcile({ deadlineMs: maxWait }); }
    catch (e) { return { d: classifyError(e), mine: false }; } // InvariantError -> halted; the journal did not list -> wait
    // I35 S8: a refused entry of this intent moved aside (<key>.r.<id>) that a person must decide (double landing) wins
    const ids = it.refusedIds ?? [];
    const asideRow = rows.find((r) => r.key !== it.key && r.entry && (r.entry as any).slot === it.key && ids.includes((r.entry as any).id) && (r.outcome === 'conflict' || r.outcome === 'undecidable' || (r.outcome === 'stored' && r.reason === 'refused-landed')));
    if (asideRow) {
      const d = classifyResult(asideRow);
      step({ kind: 'decision', key: it.key, from: 'reconcile', decision: d });
      return { d, mine: false, ...(d.verdict === 'done' ? { landed: { key: asideRow.key, id: (asideRow.entry as any).id } } : {}) };
    }
    const row = rows.find((r) => r.key === it.key);
    const id = row?.entry && typeof (row.entry as any).id === 'string' ? (row.entry as any).id as string : undefined;
    // this intent's row: the entry it recorded for its last send (never by time: REPORT §2 가/다)
    const mine = id !== undefined && it.entryId !== undefined && id === it.entryId;
    // another call's entry that is now gone (stored / dropped) says nothing of this intent: as if there were none
    // I895: and one the wallet refused that this intent never recorded as its own says nothing of whether its send went: no send by itself
    const gone = row !== undefined && id !== undefined && !mine && (row.outcome === 'stored' || row.outcome === 'dropped' || (row.reason === 'refused-until-ttl' && !ids.includes(id)));
    const d = row && !gone ? classifyResult(row) : noEntry(it);
    step({ kind: 'decision', key: it.key, from: row && !gone ? 'reconcile' : 'no-entry', decision: d });
    return { d, mine, ...(mine && (d.row === 'done.refused-landed' || d.row === 'done.landed-untold') ? { landed: { key: row!.key, id: id! } } : {}) };
  }

  async function drive(h: Hold, first: 'send' | 'check', allowSend: boolean): Promise<FlowResult> {
    const key = h.key;
    let sends = 0, waits = 0;
    const budget = (first === 'send' ? 1 : 0) + maxRetries; // sends this drive may make
    let mode = first;
    let last: Decision | undefined;
    const lost = (): FlowResult => { step({ kind: 'claimed', key, by: 'lost' }); return { status: 'claimed', key, sends, ...(last ? { decision: last } : {}) }; };
    for (;;) {
      let d: Decision;
      let missed: boolean; // positive evidence: this send did not reach the chain and cannot land
      let marker: { key: string; id: string } | undefined; // this intent's refused send that landed, still marked in the journal
      if (mode === 'send') {
        // durable before the bytes may leave (a cut from here on reads 'maybe'), and the fence: no claim, no send
        if (!(await put(h, (c) => { const n: Intent = { ...c, sent: 'maybe' }; delete n.entryId; delete n.txIds; return n; }))) return lost();
        sends++;
        step({ kind: 'send', key, n: sends });
        const s: Send = { h, startedMs: now() };
        active.set(key, s);
        const it = h.it;
        let result: CallResult | undefined, err: unknown, failed = false;
        try { result = await guard.callTx({ contractAddress: it.contractAddress.toLowerCase(), privateStateId: it.privateStateId, circuitId: it.circuitId, ...(it.args !== undefined ? { args: it.args } : {}) }); }
        catch (e) { failed = true; err = e; }
        finally { if (active.get(key) === s) active.delete(key); }
        await h.q;
        if (!failed) { await finish(h); return { status: 'done', key, result, sends }; }
        d = classifyError(err);
        // I35 S8: the refused call that landed (RefusedCallLandedError) is this intent's only if flow recorded it as one
        // of its own refused sends; another call's landing says nothing of this intent (it was not sent): a person decides
        // I50: a held press (landed-untold) names an earlier call of the same request: never this send, which did not go
        if (d.row === 'done.landed-untold' || d.row === 'done.refused-landed' && !(isObj(err) && isObj((err as any).entry) && (h.it.refusedIds ?? []).includes((err as any).entry.id))) {
          d = { verdict: 'human', row: 'needs-decision.refused-landed-other', state: 'needs-decision', reason: 'refused-landed-other' };
        }
        // flow saw this send handed over (beforeSubmit / submitted), and then "not sent" (another guard, REPORT §1: this
        // package's guard never says so after the hand-over): not taken as evidence. The node may have the bytes: reconcile() decides from the chain.
        const refusedLate = s.handed === true && wasNotSent(err);
        if (refusedLate && d.verdict === 'retry') d = { verdict: 'wait', row: 'checking.handed-over', state: 'checking', reason: 'handed-over' };
        // a wallet refusal is no evidence either (S8: the wallet may have relayed it; the guard keeps its entry, and says
        // wasRefused, not wasNotSent; ACCEPTANCE-RC3 #3)
        missed = !refusedLate && (wasNotSent(err) || d.state === 'dropped');
        step({ kind: 'decision', key, from: 'callTx', decision: d });
        const own = ownEntry(err);
        if ((wasNotSent(err) && !refusedLate) || own) {
          // not sent: no entry of this send is on the chain (a PendingCallError names another call's entry); handed
          // over: the error names this send's entry, whatever the events said
          const refused = walletRefusal(err) || nodeRefusal(err);
          const ok = await put(h, (c) => {
            const n: Intent = { ...c }; delete n.entryId; delete n.txIds;
            if (own) { n.entryId = own.id; if (own.txIds?.length) n.txIds = own.txIds; }
            if (refused && own && !(c.refusedIds ?? []).includes(own.id)) n.refusedIds = [...(c.refusedIds ?? []), own.id];
            return n;
          });
          if (!ok) return lost();
        }
      } else {
        const c = await check(h.it);
        d = c.d; marker = c.landed;
        missed = c.mine && d.state === 'dropped';
      }
      if (missed && h.it.sent !== 'no' && !(await put(h, (c) => ({ ...c, sent: 'no' })))) return lost();
      last = d;
      switch (d.verdict) {
        case 'done': await finish(h); await acknowledge(marker); return { status: 'done', key, decision: d, sends };
        case 'human': if (!(await put(h, (c) => ({ ...c, human: true })))) return lost(); return { status: 'human', key, decision: d, sends };
        case 'retry':
          if (!allowSend) { if (!(await put(h, (c) => ({ ...c, human: true })))) return lost(); return { status: 'human', key, decision: d, sends }; }
          if (sends >= budget) return { status: 'not-sent', key, decision: d, sends };
          mode = 'send'; continue;
        case 'wait': {
          if (waits >= maxWaits) return { status: 'wait', key, decision: last, sends };
          waits++;
          const ms = Math.min(maxWait, Math.max(minWait, d.retryAfterMs ?? defWait));
          step({ kind: 'sleep', key, ms });
          await sleep(ms);
          if (h.lost || h.gone) return lost();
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
      return serial(key, () => exclusive(key, async () => {
        if (await intents.get(key)) return { status: 'open', key, sends: 0 } satisfies FlowResult;
        const hs = hashOf(await o.readState(options.contractAddress, options.privateStateId)); // throws: nothing written or sent
        if (hs === null) return { status: 'human', key, sends: 0, decision: { verdict: 'human', row: 'needs-decision.not-comparable', state: 'needs-decision', reason: 'not-comparable' } } satisfies FlowResult;
        const it: Intent = claimOf({ key, id: uuid(), rev: 1, contractAddress: options.contractAddress, privateStateId: options.privateStateId, circuitId: options.circuitId, startHash: hs, sent: 'maybe', createdAt: new Date().toISOString(), ...(options.args !== undefined ? { args: options.args } : {}) });
        if (cas) { if (!(await intents.compareAndSet!(key, null, it))) return { status: 'open', key, sends: 0 } satisfies FlowResult; }
        else await intents.set(key, it);
        const h: Hold = { key, it, lost: false, gone: false, q: Promise.resolve() };
        renewing(h);
        try { return await drive(h, 'send', true); } finally { await end(h); }
      }));
    },
    /** After a restart or a 'wait': reconcile() first, then as the table says. Sends by itself only if no person was asked. */
    resume(key: string): Promise<FlowResult> {
      return serial(key, () => exclusive(key, () => held(key, (h) => drive(h, 'check', !h.it.human))));
    },
    /** The person pressed "다시 하기": the same as resume(), and it may send after a person was asked, still only under I35. */
    retry(key: string): Promise<FlowResult> {
      return serial(key, () => exclusive(key, () => held(key, async (h) => {
        if (h.it.human && !(await put(h, (c) => { const n = { ...c }; delete n.human; return n; }))) return { status: 'claimed', key, sends: 0 } satisfies FlowResult;
        return drive(h, 'check', true);
      })));
    },
    /** The person gives the intent up (nothing is sent or discarded in call-guard). A drive holding it stops at its next write. */
    async abandon(key: string): Promise<void> { await serial(key, () => intents.delete(key)); },
    pending: (key: string) => intents.get(key),
    /** Pass every guard event in: createCallGuard(providers, { …, onEvent: (e) => flow.onEvent(e) }). */
    onEvent,
    /** How drives of one intent are kept to one tab / process: Web Locks, the store's compareAndSet lease, or none. */
    claimMode,
    keyFor,
  };
}
export type Flow = ReturnType<typeof createFlow>;
