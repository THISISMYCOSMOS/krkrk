// call-guard/start: several calls that belong together ("reveal the price, take the item, take the money"), gone on with after a cut
// (INVARIANTS I187-I191). Calls guarded one by one and pressed again from the start do not do it (test/steps.probe.ts, nine cuts): the
// contract refuses the first one for ever, or takes it a second time. What is missing is only which of them landed:
//   I187  a step is done when the chain shows it: by the outcome of its call, or by the transaction ids that were written down before
//         the wallet had them. Which call the step under way is, is written down before the journal has that call. The record is in the
//         vault: encrypted, in every backup, and what is done in it stays done;
//   I188  a step is called only when the one before it is done. One that was cut off is settled first, by the guard, as any call is;
//   I189  nothing is called by itself: a step that failed or never landed goes at the next press, with those after it;
//   I190  a step the wallet refused is not passed before it was given the time to show up on the chain, whatever its arguments are now;
//   I191  each step has the app's own name. Which are done is known by name, not by place: a list that begins in another way is not gone on with.
import { batchName, CallCancelledError, NotSentError, PendingCallError, RefusedCallLandedError, type ChainReader, type EntryInfo, type JournalEntry, type JournalStore, type OpenSpec, type SettleResult } from '../src/browser.ts';
import { batchArgs } from '../src/batch.ts';
import { landedShown } from '../src/core/decide.ts';
import { accountText } from '../src/core/account.ts';
import { settleLeft } from '../src/guard.ts';
import { asPressed, requestOf, sameName, sameRequest, spellings, type Request } from '../src/core/request.ts';
import { isSince, wasTaken } from '../src/core/types.ts';
import { givenResult, recordResult, type RecordedResult } from '../src/core/result.ts';
import { H, type LockManagerLike, type Vault } from '../vault/index.ts';
import { NotNotedError, SAY, otherTabDone, adviceForError, adviceForOutcome, maybeHere, statusOf, stepsAdvice, type Advice, type AdviceContext, type CallStatus } from './advice.ts';
import type { CallOutcome, Joined, Recovery } from './index.ts';
import type { Waits } from './waits.ts';

/** The id of a record of steps in the vault. */
export const STEPS = '(steps)';

/** One step: makes ONE call of the contract it is given, and gives back what that call answered. */
export type Step = (contract: Pick<Joined, 'callTx' | 'callTxWith' | 'batch'>) => Promise<CallOutcome>;
/** The steps in their order, each under the app's own name for it: { reveal: (c) => c.callTx.reveal(id), claim: ... }. Which of them are done is written down by these names (I191). */
export type Steps = Readonly<Record<string, Step>>;
/** What a step that is done returned, now or at an earlier press. resultMissing: why there is no result (Recovery.resultMissing; 'elsewhere': another device did it). */
export interface StepResult { txId?: string; result?: unknown; resultMissing?: 'not-recorded' | 'not-encodable' | 'not-stored' | 'elsewhere'; /** CallOutcome.earlier of this step's call, at this press only. */ earlier?: Recovery }
/** ok: false: `step` (from 1) of `of` is the one it stopped at, with that call's own advice; `results` are of the steps before it. sendAgain: these steps can be pressed again; those that are done are not called. */
export type StepsOutcome =
  | { ok: true; results: StepResult[]; /** I640: a call of this press sent on what an earlier press had put in (firstInput); the last one of them. Any other `earlier` is in `results`. */ earlier?: Recovery; /** As in CallOutcome, of the last one of them: the backup has not all of it. */ backup?: 'behind' }
  | { ok: false; step: number; of: number; results: StepResult[]; status: CallStatus; sendAgain: boolean; advice: Advice; error: unknown; earlier?: Recovery; /** As in CallOutcome. */ setUp?: () => void; backup?: 'behind'; acknowledge?: () => Promise<void> };

export interface StepsDeps {
  name: string; ctx: AdviceContext; vault: Vault; locks: LockManagerLike; chain: ChainReader; ttlMarginMs: number; pollMs: number; /** GuardOptions.refusedSettleMs. */ refusedSettleMs: number;
  /** The journal of calls, as it is (the entries themselves). */
  entries: () => Promise<readonly JournalEntry[]>;
  /** guard.reconcile(). */
  settle: () => Promise<SettleResult[]>;
  /** guard.open(). */
  open: (spec: OpenSpec) => Promise<unknown>;
  /** The person was told of this landed call (guard.acknowledge). */
  tell: (key: string, id: string) => Promise<unknown>;
  /** I161, for a contract without private state: its calls wait for no backup, but the record of its steps is lost with the device. null: go on. open: the step may be under way. */
  gate?: (open: boolean) => Promise<Failure | null>;
  /** I343: a row, and a way to stop it, while a step's own function has not made its call. */
  waits?: (key: string) => Waits;
  /** I761, for a program: comes back when this step may go, and gives what lets the next request on that private state go. Throws when nothing goes from here any more. */
  turn?: (contractAddress: string, privateStateId: string, id: string) => Promise<() => void>;
}

/** One call of the step under way. step: its name (I191; a record from before has none). id: of its journal entry on the device that made it; without txIds nothing of it was handed over. entry: only without private state, where a backup does not carry the journal's entry (I56). */
interface Call { id: string; step?: string; txIds?: string[]; ttl?: number; /** I250: JournalEntry.since, or when it was made. */ since?: number | string; result?: RecordedResult; entry?: JournalEntry }
type Sent = Call & { txIds: string[]; ttl: number };
interface Done { id?: string; step?: string; txId?: string; result?: RecordedResult; elsewhere?: true }
/** going: the calls made for step done.length + 1, more than one after a refusal. told: how many steps the person knows of. */
interface Run { v: 1; name: string; contractAddress: string; privateStateId?: string; of: number; at: string; done: Done[]; going: Call[]; told: number }
/** Vault record 'steps', this device's own (no backup has it): by place, the call that is in the record and with nobody yet (as `unsent` of start/transfer.ts). */
interface Ahead { v: 1; at: Record<string, string> }
/** The steps this page is at. step: the name of the one under way; call: what it asked for, and since: when it did (monotonic). */
interface Press { /** When steps() was called (monotonic). */ since0: number; address: string; run: Run; step?: string; call?: Request; since: number; out?: Promise<CallOutcome>; /** What of it the guard of this device does not know. */ lost?: Sent[]; /** The step whose function runs now. */ turn?: Turn }
/** I345: from the moment a step's function is called until it has made its call. */
interface Turn { step: string; over: boolean; end: () => void; ended: Promise<void>; w?: Waits; /** What its call answered, or is going to. */ call?: Promise<unknown> }
/** HOLD: a press that comes while a step has not made its call waits this long to see whether it is that step's own; AFTER: how long a step's function may go on once its call was answered. */
const HOLD_MS = 3_000, AFTER_MS = 10_000;
type At = Pick<Joined, 'contractAddress' | 'privateStateId' | 'callTx' | 'callTxWith' | 'batch'>;
type Failure = Extract<CallOutcome, { ok: false }>;
const named = (name: string, message: string) => Object.assign(new NotSentError(`call-guard/start: ${message}`), { name });

/** The guard's journal, that says what it is about to have. */
export const noted = (journal: JournalStore, before: (e: JournalEntry) => Promise<void>): JournalStore => new Proxy({} as JournalStore, { has: (_, k) => k in journal,
  get: (_, k) => { const v = (journal as any)[k]; return typeof v !== 'function' ? v : k === 'create' ? async (e: JournalEntry) => { await before(e); return journal.create(e); } : v.bind(journal); } });

export function createSteps(d: StepsDeps) {
  const { vault, ctx } = d;
  /** The same on every device of this account, so that a backup carries it over; does not show the name. */
  const placeOf = async (at: At, name: string): Promise<string> => { // (I540: as the name of a payment, start/transfer.ts: the record that is furthest counts)
    const all = spellings(name).map((n) => H(['call-guard steps', accountText(vault.scope), at.contractAddress.toLowerCase(), at.privateStateId ?? null, n])); if (all.length === 1) return all[0];
    const had = (await Promise.all(all.map((a) => read(a)))).map((r) => (r ? r.done.length * 2 + (r.going.length ? 1 : 0) : -1)), most = Math.max(...had); return most < 0 ? all[0] : all[had.indexOf(most)];
  };
  const lockOf = (address: string) => `call-guard-start:${d.name}:steps:${vault.scope}:${address}`;
  const active = new Set<Press>(), /** Entry ids of calls that can never land any more, or never went: no older copy of the record brings one back while this page is at it (a new look does: read()). */ over = new Set<string>(), /** What could not be written, only that: another tab may have gone on since. */ kept = new Map<string, Run>(), /** By place: the entry ids and transaction ids of its steps. What became of those is told by these steps. */ ids = new Map<string, Set<string>>();

  /** Both are true: a step that is done stays done (I187), and a call that either of them knows of is under way until it is seen what became of it. */
  const merge = (p: Run | null | undefined, r: Run): Run => {
    if (!p) return r;
    const told = Math.max(p.told, r.told), of = Math.max(r.of, p.done.length); if (p.done.length !== r.done.length) return { ...r, of, told, ...((x) => ({ done: x.done, going: x.going }))(p.done.length > r.done.length ? p : r) };
    return { ...r, told, going: [...p.going.map((x) => newer(x, r.going.find((y) => y.id === x.id))), ...r.going.filter((y) => !p.going.some((x) => x.id === y.id))].filter((x) => !over.has(x.id)) };
  };
  /** One call in two copies of a record: the one that says more of it. */
  const newer = (x: Call, y?: Call): Call => (!y ? x : !x.txIds !== !y.txIds ? (x.txIds ? x : y) : (y.entry?.updatedAt ?? '') < (x.entry?.updatedAt ?? '') ? x : y);
  /**
   * look: of these steps, by whoever holds their lock. I364, I391: what this page made of a call before (over) is asked anew there: a restore may have brought its transaction since, in the
   * journal or, without private state, in the record alone (I56), and another device may have sent it. One that is over is so again a moment later (stand()).
   */
  const read = async (address: string, look = false): Promise<Run | null> => {
    const x: any = await vault.forContract(address).get(STEPS); if (look && x?.v === 1) for (const g of (x as Run).going) over.delete(g.id);
    const mine = kept.get(address), run = x?.v === 1 ? (mine ? merge(x, mine) : x as Run) : mine ?? null;
    if (run) note(address, run); return run;
  };
  const note = (address: string, run: Run) => { ids.set(address, new Set([...run.done, ...(run.done.length < run.of ? run.going : [])].flatMap((x) => [x.id, (x as Done).txId, ...((x as Call).txIds ?? [])]).filter((id) => id !== undefined))); };
  /** Throws when it could not be written; this page knows it all the same, and its next write has it. */
  const save = async (address: string, run: Run): Promise<Run> => {
    let all = run; kept.set(address, merge(kept.get(address), run)); note(address, kept.get(address)!);
    await vault.update<Run>(address, STEPS, (p) => (all = merge(p, run)));
    kept.delete(address); note(address, all); return all;
  };
  const about = (e: Pick<EntryInfo, 'id' | 'txIds'>, x: Done | Call) => e.id === x.id || !!e.txIds?.some((t) => ('txId' in x ? x.txId === t : !!(x as Call).txIds?.includes(t)));
  const here = (e: Pick<JournalEntry, 'contractAddress' | 'privateStateId'>, run: Run) => e.contractAddress.toLowerCase() === run.contractAddress && (e.privateStateId ?? '') === (run.privateStateId ?? '');
  const recorded = async () => (await vault.list()).entries.filter((e) => e.privateStateId === STEPS).map((e) => e.contractAddress);

  /** What the journal has of the calls under way by now: the transactions they became (and how each stands, for the device a backup goes to). */
  async function filled(run: Run, next?: JournalEntry): Promise<Run> {
    if (!run.going.length) return run;
    const es = next ? [next] : await d.entries(), going = run.going.map((g): Call => {
      const e = es.find((x) => x.id === g.id); if (!e?.txIds?.length || !e.ttl) return g;
      return { ...g, id: e.id, txIds: [...e.txIds], ttl: Date.parse(e.ttl), since: e.since ?? e.createdAt, ...(e.result ? { result: e.result } : {}), ...(run.privateStateId === undefined ? { entry: e } : {}) };
    });
    return JSON.stringify(going.map(brief)) === JSON.stringify(run.going.map(brief)) ? run : { ...run, going };
  }
  const callOf = (me: Press, id: string): Call => ({ id, ...(me.step === undefined ? {} : { step: me.step }) });
  const brief = (g: Call) => [g.id, g.txIds, g.entry && [g.entry.refused, g.entry.refusedBy, g.entry.slot, g.entry.passedBy, g.entry.passedRefused, !!g.entry.tx]];
  /**
   * Called before the journal has a new call (noted(), below): from its journal entry on the guard may send it again by itself, also
   * after the page died (I47). Not written (a full disk): it throws, and nothing is journaled or sent.
   */
  async function begun(e: JournalEntry): Promise<void> {
    if (e.slot === undefined && e.landed === undefined) for (const me of active) if (me.call && here(e, me.run) && sameRequest(e, me.call) !== false && !me.run.going.some((g) => g.id === e.id)) {
      // I810: an earlier call of this very step that the journal has let go of since stand() looked (another request, tab or process settled it and said so): it may be on the chain, and then the step is done
      const was = me.run.going.filter((g) => g.txIds?.length), es = was.length ? await d.entries() : []; for (const g of was) if (!es.some((x) => about(x, g)) && !await never(g)) throw new NotSentError('call-guard/start: an earlier call of this step was settled meanwhile; not sent, press again to go on');
      me.run = await save(me.address, { ...me.run, going: [...me.run.going, callOf(me, e.id)] });
    }
  }
  /**
   * Before the envelope of a call without private state is written (I162): no backup carries its journal entry (I56), so the record says which
   * transaction it is before that. next: the entry as it is journaled next. Gives back where the record is, and what to call once the envelope is
   * there: from then on it may have gone; or, stopped, that it never will (I398). undefined: no step. Not written: it throws, and nothing goes.
   */
  async function ahead(next: JournalEntry): Promise<{ address: string; goes: () => Promise<unknown>; stopped: () => Promise<void> } | undefined> {
    for (const me of active) if (me.call && me.run.going.some((g) => g.id === next.id)) {
      const call = me.call; await mark(me.address, next.id); me.run = await save(me.address, await filled(me.run, next));
      return { address: me.address, goes: async () => { if (me.call === call) await mark(me.address); }, // (cancelled meanwhile: it stays with nobody)
        stopped: async () => { over.add(next.id); me.run = await save(me.address, { ...me.run, going: me.run.going.filter((g) => g.id !== next.id) }); } };
    }
    return undefined;
  }
  const mark = (address: string, id?: string) => vault.record<Ahead>('steps', (k) => { if (k?.at[address] === id) return undefined; const { [address]: _, ...others } = k?.at ?? {}; return { v: 1, at: { ...others, ...(id === undefined ? {} : { [address]: id }) } }; });
  /** Without the call that never went from here: the page died, or it was stopped, while its envelope was being written. */
  async function went(address: string, run: Run): Promise<Run> {
    const id = run.going.length ? (await vault.record<Ahead>('steps'))?.at[address] : undefined;
    if (id === undefined || !run.going.some((g) => g.id === id) || (await d.entries()).some((e) => e.id === id && e.txIds?.length)) return run;
    over.add(id); return { ...run, going: run.going.filter((g) => g.id !== id) };
  }
  /**
   * I190: called when the bytes of `next` would go. Without private state the guard lets requests with other arguments go side by side, so it does
   * not ask about an earlier call of this very step that the wallet refused: that one may have been sent all the same, and both would land. So it
   * is waited for here as the guard does for a contract with private state (I35): the chain is asked until refusedSettleMs passed since the
   * refusal. Landed: the step is done by it, and `next` is not sent. No answer: not sent. (The very same request is the guard's own; one that was
   * taken by the wallet holds the step: I174.)
   */
  async function clear(next: JournalEntry): Promise<void> {
    for (const me of active) if (me.call && me.run.privateStateId === undefined && me.run.going.some((g) => g.id === next.id)) for (const call = me.call; ;) {
      const at = performance.now(), wall = Date.now(), es = await d.entries(); let left = 0, silent: { e: unknown } | undefined;
      for (const g of me.run.going) {
        const e = es.find((x) => x.id === g.id) ?? g.entry; if (!e?.txIds?.length || !e.refused || e.id === next.id || wasTaken(e) || sameRequest(e, call) === true) continue;
        const seen = await d.chain.observe(e.txIds).catch((e: unknown) => { silent = { e }; });
        if (seen?.pruned && !seen.found) silent = { e: 'the indexer has lost its history' };
        if (seen && landedShown(e, seen.found)) { const r = (await d.settle()).find((x) => x.entry?.id === e.id); if (r) throw new RefusedCallLandedError(e, r); silent = { e: 'it landed, and that could not be written down' }; }
        left = Math.max(left, settleLeft(e, me.since, at, wall, seen ? seen.time.getTime() : undefined, d.refusedSettleMs));
      }
      if (left <= 0) { if (silent) throw new NotSentError(`call-guard/start: the chain cannot be asked about the earlier call of this step that the wallet refused (${String((silent.e as Error | undefined)?.message ?? silent.e)}); not sent, try again`, { cause: silent.e }); break; }
      await new Promise((r) => setTimeout(r, Math.min(d.pollMs, left)));
      if (me.call !== call) throw new NotSentError('call-guard/start: this step ended while it waited for the earlier call that the wallet refused; not sent');
    }
  }
  /**
   * Called for every call of this page when its journal entry is 'submitting' and nothing has gone out: writes down which transactions those are. Not written: it throws, and nothing goes (I361):
   * the journal lets go of an entry once its answer was heard, and where the step could not be written down as done then, the next page or another tab would find nothing of it and make it once more.
   * Not before the envelope: that has the journal entry, and the record of a transaction without its entry would say that it may have gone (on another device: until its TTL).
   */
  async function handing(): Promise<void> {
    for (const me of active) if (me.call) try { await fill(me); } catch (cause) { if (me.run.going.some((g) => !g.txIds)) throw new NotNotedError(cause); /* else the record names it already, and the next look takes the rest from the journal */ }
  }
  const fill = async (me: Press) => { const run = await filled(me.run); if (run !== me.run) me.run = await save(me.address, run); };
  /**
   * This very request, in the journal already (another button of the app made it, and nobody was told of it): it is this step.
   * Written down first, because the guard tells of it only once. A call of other steps is not this one.
   */
  async function found(me: Press): Promise<void> {
    const es = (await d.entries()).filter((e) => e.txIds?.length && e.ttl && here(e, me.run) && sameRequest(e, me.call!) === true && ![...me.run.done, ...me.run.going].some((x) => about(e, x))); if (!es.length) return;
    const others = (await Promise.all((await recorded()).filter((a) => a !== me.address).map((a) => read(a)))).filter((x): x is Run => !!x), mine: Call[] = [];
    for (const e of es) {
      const run = others.find((x) => [...x.done, ...x.going].some((y) => about(e, y)));
      if (!run) mine.push(callOf(me, e.id)); else if (e.landed !== undefined && run.done.some((y) => about(e, y))) await d.tell(e.key, e.id); // (those are done with it)
    }
    if (mine.length) me.run = await save(me.address, await filled({ ...me.run, going: [...me.run.going, ...mine] }));
  }

  /** How the step under way stands. none: nothing of it can land. open: the guard has it, and holds the step until it is settled. aside: the guard has it, and another request went past it: a press goes on with it (I174). lost: nobody has it, and it could still land. part: it landed in part. run: with what the journal knew of it, and without what is over. refused: those the guard lets another request past, after the time they need to show up (I35, clear()). */
  async function stand(address: string, was: Run): Promise<{ run: Run; refused?: Set<string> } & ({ is: 'none' | 'open' | 'aside' | 'lost' | 'part' | 'offline' | 'unread'; lost?: Sent[] } | { is: 'landed'; by: Call; r?: SettleResult })> {
    const still = await went(address, was); if (still !== was) was = await save(address, still); /* (I398: at once, for the next envelope) */ if (!was.going.length) return { is: 'none', run: was };
    const now = await filled(was), run = now === was ? was : await save(address, now), rs = await d.settle(), left = new Set<'open' | 'aside' | 'part' | 'offline' | 'unread'>(), lost: Sent[] = [], refused = new Set<string>();
    for (const by of run.going) {
      const r = rs.find((x) => x.entry && about(x.entry, by));
      if (r?.outcome === 'stored') return { is: 'landed', by, r, run };
      if (r) {
        if (r.outcome !== 'dropped') left.add(r.outcome === 'pending' && r.entry!.slot && wasTaken(r.entry!) ? 'aside' : 'open'); else over.add(by.id);
        if (r.outcome === 'pending' && r.entry!.refused && !wasTaken(r.entry!)) refused.add(by.id);
        continue;
      }
      if (rs.some((x) => !x.entry && x.outcome === 'offline')) { left.add('unread'); continue; } // I334: an entry could not be read now, and it may be this one (I442: this device's own record, not the network)
      if (!by.txIds) { over.add(by.id); continue; } // the journal has let go of it, and it had not been handed over
      // it landed and the page died before that was written here, its time is over, or it came with a backup without its entry
      await vault.checkNetwork(); // (I461: read from this device: when that throws, it is not that the chain is away, and waiting does not end it)
      try {
        const { found, time, pruned } = await d.chain.observe(by.txIds, { until: by.ttl! + d.ttlMarginMs, since: by.since ?? by.entry?.createdAt }); // (I250)
        if (found?.status === 'SucceedEntirely') return { is: 'landed', by, run };
        if (found?.status === 'FailFallible' && !by.entry) left.add('part'); // (with its entry the guard says what became of it)
        else if (pruned) left.add('offline'); // (it has no history to say "never" from: decide())
        else if (found?.status === 'FailFallible' || !(time.getTime() > by.ttl! + d.ttlMarginMs)) lost.push(by as Sent); // (FailEntirely too: the same bytes can still land)
        else over.add(by.id);
      } catch { left.add('offline'); }
    }
    return { is: left.has('offline') ? 'offline' : left.has('unread') ? 'unread' : left.has('part') ? 'part' : lost.length ? 'lost' : left.has('open') ? 'open' : left.has('aside') ? 'aside' : 'none', lost, refused, run: { ...run, going: run.going.filter((g) => !over.has(g.id)) } };
  }
  /** I394: the chain says that this call never landed and never can. No answer, no history, or in a block with nothing applied: false. */
  const never = async (g: Call): Promise<boolean> => { if (!g.txIds || !g.ttl) return false; try { await vault.checkNetwork(); const { found, time, pruned } = await d.chain.observe(g.txIds, { until: g.ttl + d.ttlMarginMs, since: g.since ?? g.entry?.createdAt }); return !found && !pruned && time.getTime() > g.ttl + d.ttlMarginMs; } catch { return false; } };
  /** Every one of them is as `ok` says, or over for good: the chain is asked only about the others. */
  const allBut = async (l: Call[], ok: (g: Call) => boolean): Promise<boolean> => { for (const g of l) if (!ok(g) && !await never(g)) return false; return true; };
  const same = (p: Run, q: Run, x: { step?: string }, y: { step?: string }) => (x.step === undefined || y.step === undefined ? p.of === q.of : x.step === y.step);
  /**
   * I399, the one rule for both ways: does `all` have everything that `part` has? Every step that is done there is done here; and every call under way there did its step here, or is under way
   * here too with all its transactions, or is nothing any more (gone(): as the caller knows; or the chain says that it can never land). Another call for the same step is something else: both can land.
   */
  const covers = async (all: Run, part: Run, gone: (g: Call, next: Done | undefined) => boolean): Promise<boolean> => part.done.length <= all.done.length && part.done.every((x, i) => same(all, part, x, all.done[i]))
    && allBut(part.going, (g) => all.done.slice(part.done.length).some((x) => about(g, x)) || all.going.some((x) => x.id === g.id && (g.txIds ?? []).every((t) => x.txIds?.includes(t))) || gone(g, all.done[part.done.length]));
  /** The step under way is done; only after that is written is the guard's mark of it taken away, or the next step could be taken for this one. */
  async function finish(address: string, run: Run, x: Done, r?: SettleResult): Promise<Run> {
    try { run = await save(address, { ...run, done: [...run.done, x], going: [] }); } catch { return kept.get(address)!; } // (after a cut the chain is asked again)
    if (r?.entry && r.journal !== 'removed') await d.tell(r.key, r.entry.id).catch(() => {});
    return run;
  }
  /** The guard's marks of steps that are done, where the page died between the two writes of finish(): the next press of anything else would be told of them, by a time at which nobody pressed (I372). */
  const marks = async (run: Run) => { for (const e of await d.entries().catch(() => [])) if (e.landed !== undefined && run.done.some((x) => about(e, x))) await d.tell(e.key, e.id).catch(() => {}); };
  const doneBy = (by: Call, e?: Pick<EntryInfo, 'txIds'>, result = by.result): Done => { const txId = by.txIds?.[0] ?? e?.txIds?.[0]; return { id: by.id, ...(by.step === undefined ? {} : { step: by.step }), ...(txId ? { txId } : {}), ...(result ? { result } : {}) }; };
  const given = (run: Run, beside?: Map<number, Recovery>): StepResult[] => run.done.map((x, i) => {
    const v = x.elsewhere ? { known: false as const, why: 'elsewhere' as const } : givenResult(x.result), e = beside?.get(i);
    return { ...(x.txId ? { txId: x.txId } : {}), ...(v.known ? { result: v.value } : { resultMissing: v.why }), ...(e ? { earlier: e } : {}) };
  });

  /** I676: a step that is done is not called again, so what was put in for it this time went nowhere. Whether it is another value nobody here knows. */
  const doneBefore = (): Recovery => ({ key: STEPS, outcome: 'stored', detail: 'steps that an earlier press did, with the input of that press', sendAgain: false, firstInput: true, advice: { ...adviceForOutcome('stored', undefined, d.ctx).advice, text: SAY.stepsBefore[d.ctx.lang] } });

  /** The answer of the call of the step under way as a step that is done, or null: it is not. */
  function landed(run: Run, r: CallOutcome): Done | null {
    if (r.ok) { const txId = (r.result as { txId?: string }).txId; return { ...(txId ? { txId } : {}), result: recordResult(r.result.result) }; }
    if (r.status !== 'already-done') return null;
    if (r.advice.code === 'done-elsewhere') { const id = maybeHere(r.advice) ? run.going.at(-1)?.id : undefined; return { ...(id === undefined ? {} : { id }), elsewhere: true }; } // (I395: its mark goes with the step, marks())
    const s = r.error instanceof PendingCallError || r.error instanceof RefusedCallLandedError ? r.error.settled : undefined, by = s?.entry && s.outcome === 'stored' && run.going.find((g) => about(s.entry!, g)); if (!by) return null; // another request, told now: the next press goes on
    return doneBy(by, s.entry, by.result ?? (r.earlier && 'result' in r.earlier ? recordResult(r.earlier.result) : undefined));
  }
  const failed = (error: unknown): Failure => ({ ok: false, ...adviceForError(error, ctx), error });
  const stop = (e: Pick<JournalEntry, 'id' | 'circuitId'>, what: string): Failure => failed(new PendingCallError(e, what));
  /** Nothing was sent: the record, or the journal, could not be read or written. */
  const unsent = (error: unknown): Failure => failed(new NotSentError(`call-guard/start: steps(): ${String((error as Error | undefined)?.message ?? error)}; not sent`, { cause: error }));
  /** What a step gets: the contract, for one call. */
  function view(at: At, me: Press, open: boolean, turn: Turn): Parameters<Step>[0] {
    const ours = <T>(go: () => T): T => { own++; ownSince = me.since0; try { return go(); } finally { own--; } };
    const one = (circuitId: string, args: readonly unknown[], go: () => Promise<CallOutcome>, requestId?: string) => {
      if (me.out || me.turn !== turn) throw new Error('call-guard/start: steps(): one call in each step (batch() puts several into one transaction)');
      try { turn.w?.take(); } catch (error) { return Promise.resolve(failed(error)); } turn.end(); // I343: its call has a row of its own; or it was stopped before this
      const call = me.call = requestOf(circuitId, args, requestId); me.since = performance.now(); const other = [...active].find((o) => o !== me && o.call && o.run.contractAddress === me.run.contractAddress && o.run.privateStateId === me.run.privateStateId && o.call.circuitId === circuitId && o.call.text === call.text);
      return turn.call = me.out = (async () => { if (other) return { ...stop({ id: other.address, circuitId }, 'other steps of this page are making the very same call right now; not sent'), ...(d.turn ? { sendAgain: true } : {}) /* I761 */ }; const no = me.run.privateStateId === undefined ? await d.gate?.(open) : null; if (no) return no; try { await found(me); } catch (error) { return unsent(error); } return (open ? await another(me, args, requestId) : null) ?? ours(go); })();
    };
    const each = (fs: Joined['callTx'], requestId?: string): Joined['callTx'] => Object.freeze(Object.fromEntries(Object.entries(fs).map(([c, f]) => [c, (...given: unknown[]) => { const args = asPressed(given); return one(c, args, () => f(...args), requestId); }])));
    return { callTx: each(at.callTx), callTxWith: (o) => each(at.callTxWith(o), o.requestId), batch: (given, was) => { const calls = asPressed(given), o = was && { ...was }, list = (calls ?? []).map((c) => ({ circuitId: c?.circuit, args: c?.args })); return one(batchName(list), batchArgs(list), () => at.batch(calls, o), o?.requestId); } };
  }
  /**
   * I188: a step pressed with other arguments would pass its own open call: without private state the guard lets different requests go
   * side by side, and with it one that the wallet took and then refused to send once more lets another request past (I47, I174). And
   * without private state, what a backup brought here without its entry (I56) is given to this guard first, which then waits for it,
   * sends it again or goes past it as it would have on the other device. It is done at a press: the arguments name its place (they are not kept).
   */
  async function another(me: Press, args: readonly unknown[], requestId?: string): Promise<Failure | null> {
    // I400: two devices each made this step, and nobody refused either of them: whichever is sent on, the other one can land beside it. The chain decides, or their time
    if (me.run.privateStateId === undefined) {
      let l: readonly JournalEntry[]; try { l = await d.entries(); } catch (error) { return unsent(error); }
      const both = me.run.going.filter((g) => { const e = l.find((x) => x.id === g.id) ?? g.entry; return !!g.txIds?.length && !e?.refused; }); if (both.length > 1) return stop({ id: both[0].id, circuitId: me.call!.circuitId }, 'two devices each made this step, and either call can still land; not sent');
    }
    // (a refused one that a later one went past comes first, as when a backup carries them: I151)
    for (const g of me.run.privateStateId !== undefined ? [] : [...me.lost ?? []].sort((a, b) => Number(!!b.entry?.slot) - Number(!!a.entry?.slot))) {
      const e = g.entry, bytes = e?.txTtl ? undefined /* (I510: as in portable/import.ts) */ : e?.tx ?? e?.carriedTx; if (!e || sameRequest(e, me.call!) !== true) return stop(e ?? { id: g.id, circuitId: me.call!.circuitId }, 'this step was sent before, on another device, and it is not known yet whether it landed; not sent');
      try {
        await d.open({ phase: 'submitted', id: e.id, contractAddress: me.run.contractAddress, circuitId: e.circuitId, args, ...(requestId === undefined ? {} : { requestId }), txIds: e.txIds!, ttl: e.ttl!, createdAt: e.createdAt, ...(isSince(e.since) ? { since: e.since } : {}) /* I751 */, ...(e.pressedAt !== undefined ? { pressedAt: e.pressedAt } : {}), ...(e.era !== undefined ? { era: e.era } : {}), ...(e.result !== undefined ? { result: e.result } : {}), ...(e.fallibleIn ? { fallibleIn: e.fallibleIn } : {}),
          ...(e.refused ? { refused: e.refused, ...(wasTaken(e) ? { taken: true as const } : e.refusedBy ? { refusedBy: e.refusedBy } : {}) } : bytes ? { tx: bytes } : {}), ...(e.slot !== undefined ? { aside: e.passedBy ? { passedBy: e.passedBy } : {} } : {}), ...(e.passedRefused?.length ? { passedRefused: e.passedRefused } : {}) });
      } catch (error) { return failed(error); }
    }
    let es: readonly JournalEntry[]; try { es = await d.entries(); } catch (error) { return unsent(error); }
    const e = es.find((x) => (!x.refused || wasTaken(x)) && x.landed === undefined && me.run.going.some((g) => about(x, g)) && sameRequest(x, me.call!) === false);
    return e ? stop(e, 'this step was sent before with other arguments and is not settled; not sent') : null;
  }

  /**
   * I345: a step makes its one call by the contract it is given: the record of the steps knows no other, so a call that went another way landed, and the next press made it
   * once more. While a step's function has not made its call, no other press of this page goes: at once where that function itself makes it, and where that cannot be told
   * (another button, at that very moment) after a short wait. null (at once, or after that): it can go. Has to be called before anything is waited for.
   */
  const turns = new Set<Turn>(); let own = 0, ownSince = 0, inside: Turn | undefined;
  function mayPress(): Promise<NotSentError | null> | null {
    const why = (t: Turn, more: string) => `call-guard/start: steps(): step '${t.step}' has not made its call yet, and ${more}. A step makes one call of the contract it is given (c.callTx, c.callTxWith, c.batch): for two contracts, one steps() for each, one after the other. Not sent`;
    if (own || !turns.size) return null; if (inside) return Promise.resolve(Object.assign(new NotSentError(why(inside, 'its function called something else')), { name: 'StepElsewhereError' }));
    const open = [...turns]; let t: ReturnType<typeof setTimeout>;
    return Promise.race([Promise.all(open.map((x) => x.ended)), new Promise((r) => { t = setTimeout(r, HOLD_MS); })]).then(() => { clearTimeout(t); const still = open.find((x) => !x.over); return still ? new NotSentError(why(still, 'something else was pressed meanwhile')) : null; });
  }
  /** The app's function of a step, up to the answer of its call. Throws what it threw, or CallCancelledError when it was stopped before it made its call. */
  async function runStep(at: At, me: Press, f: Step, step: string, open: boolean): Promise<void> {
    let end!: () => void; const ended = new Promise<void>((r) => { end = r; }), turn: Turn = { step, over: false, ended, end: () => { turn.over = true; turns.delete(turn); end(); }, ...(d.waits ? { w: d.waits(me.address) } : {}) };
    me.turn = turn; turns.add(turn); let its: Promise<unknown>, t: ReturnType<typeof setTimeout> | undefined;
    try { const was = inside; inside = turn; try { its = Promise.resolve(f(view(at, me, open, turn))); } finally { inside = was; } its.catch(() => {});
      const late = ended.then(() => turn.call).catch(() => {}).then(() => (turn.call ? new Promise<void>((r) => { t = setTimeout(r, AFTER_MS); }) : its)); // (its call has been answered: what the function does after that keeps the next step for a moment, not for ever)
      await Promise.race([turn.w ? turn.w.or(its) : its, late]);
    } finally { clearTimeout(t); turn.end(); turn.w?.end(); }
  }

  async function steps(at: At, name: string, list: Steps): Promise<StepsOutcome> {
    if (typeof name !== 'string' || !name.trim()) throw new Error("call-guard/start: steps(name, { ... }): name is your own name for this one piece of work ('settle:' + auctionId), the same at every press of it");
    const names = list && typeof list === 'object' && !Array.isArray(list) ? Object.keys(list) : [];
    if (!names.length || names.some((n) => typeof list[n] !== 'function')) throw new Error('call-guard/start: steps(name, { reveal: (c) => c.callTx.reveal(id), claim: (c) => c.callTx.claim(id) }): the steps in their order, each a function that makes one call, under a name of your own. Not an array: which of them are done is known by name, also in a later version of your app');
    if (names.some((n) => /^\d+$/.test(n))) throw new Error('call-guard/start: steps(name, { ... }): a step is named with a number only (JavaScript puts those first, whatever their order is): give it a word');
    list = { ...list }; const since0 = performance.now(); // I342
    const beside = new Map<number, Recovery>();
    let run: Run = { v: 1, name, contractAddress: at.contractAddress.toLowerCase(), ...(at.privateStateId === undefined ? {} : { privateStateId: at.privateStateId }), of: names.length, at: new Date().toISOString(), done: [], going: [], told: 0 };
    const no = (r: { advice: Advice; sendAgain: boolean; status?: CallStatus; earlier?: Recovery; setUp?: () => void; backup?: 'behind'; acknowledge?: () => Promise<void> }, error: unknown): StepsOutcome =>
      ({ ok: false, step: Math.min(run.done.length + 1, run.of), of: run.of, results: given(run, beside), status: r.status ?? statusOf(r.advice.code), sendAgain: r.sendAgain, advice: r.advice, error, ...(r.earlier ? { earlier: r.earlier } : {}), ...(r.setUp ? { setUp: r.setUp } : {}), ...(r.backup ? { backup: r.backup } : {}), ...(r.acknowledge ? { acknowledge: r.acknowledge } : {}) });
    const held = await mayPress(); if (held) return no(adviceForError(held, ctx), held); // I345
    let address: string; try { address = await placeOf(at, name); } catch (error) { return no(unsent(error), error); }
    // (a look holds lockOf() for a moment: waited for, and not taken for another press)
    let begun = false; const go = (lock: boolean) => { begun = true; return press(lock); };
    try { return await d.locks.request(`${lockOf(address)}:press`, { mode: 'exclusive', ifAvailable: true }, (lock) => (lock ? d.locks.request(lockOf(address), { mode: 'exclusive' }, () => go(true)) : go(false))); }
    catch (error) { if (begun) throw error; /* (what the app's own function threw comes through) */ return no(unsent(error), error); } // I338: the folder of the locks cannot be read
    async function press(lock: boolean): Promise<StepsOutcome> {
      try { run = await read(address, true) ?? run; } catch (error) { return no(unsent(error), error); }
      if (!lock) { const error = new PendingCallError({ id: address, circuitId: name }, 'these steps are being done right now (this page or another tab); nothing was sent'); Object.assign(error, { elsewhere: true, sameRequest: true }); /* (isElsewhere() of start/othertab.ts) */ return no(adviceForError(error, ctx), error); }
      /** I191: what is done is not what this list begins with. (A record from before the names: only a list as long as it was goes on.) */
      const other = (): StepsOutcome | null => {
        const old = [...run.done, ...run.going].some((x) => x.step === undefined) && run.of !== names.length; if (!old && !run.done.some((x, i) => i < names.length && x.step !== undefined && !sameName(x.step, names[i]))) return null;
        const done = run.done.map((x, i) => x.step ?? `(step ${i + 1})`);
        return no({ advice: stepsAdvice(ctx, 'changed'), sendAgain: false }, Object.assign(named('StepsChangedError', `steps('${name}'): done already: ${done.join(', ') || 'none'}${old ? ` (of ${run.of})` : ''}; called with ${names.join(', ')} now; not sent. Begin with those that are done, under their names and in their order, or give other work another name`), { done }));
      };
      const changed = other(); if (changed) return changed;
      const me: Press = { address, run: run = { ...run, of: Math.max(names.length, run.done.length) }, since: 0, since0 }; active.add(me);
      try {
        // a mark of a step that is done (the page died between the two writes of finish()): an equal step after it would be held for it
        await marks(run);
        let been = run.done.length > 0; // I676: steps an earlier press did
        for (;;) {
          const changed = other(); if (changed) return changed; if (run.done.length >= names.length) break; // (a call of the list before this one may have landed)
          let leave = () => {}; if (d.turn && at.privateStateId !== undefined) try { leave = await d.turn(at.contractAddress, at.privateStateId, `steps ${address}`); } catch (error) { return no(unsent(error), error); }
          try { // (until the step is written down as done: before that an equal step of other work would be taken for this one. I810: and from before it is asked how the step stands: the request in front may settle a call of it)
          let s: Awaited<ReturnType<typeof stand>>; try { s = await stand(address, run); } catch (error) { return no(unsent(error), error); } me.run = run = s.run;
          if (s.is === 'landed') { been = true; me.run = run = await finish(address, run, doneBy(s.by, s.r?.entry), s.r); continue; }
          const i = run.done.length, step = names[i], before = run.going.find((g) => g.step !== undefined && !sameName(g.step, step) && !s.refused?.has(g.id)); // (of the list before this one: it is waited for, or it would land beside the step that has its place now)
          // (with a private state its entry is in the journal, or came with the backup: where the guard does not hold the step for it, only the chain can say)
          if (s.is === 'offline' || s.is === 'unread' || s.is === 'part' || (s.is === 'lost' && run.privateStateId !== undefined) || (s.is !== 'none' && before)) return no({ ...adviceForOutcome(s.is === 'offline' || s.is === 'unread' ? 'offline' : s.is === 'part' ? 'undecidable' : 'pending', undefined, ctx, s.is === 'unread' ? { reason: 'not-looked-at' } : {}), ...(s.is === 'part' ? { acknowledge: () => forget(address).catch(() => {}) } : {}) }, named('StepsOpenError', `step ${i + 1}${before ? ` ('${before.step}' then)` : ''} was sent before, and ${s.is === 'offline' ? 'the chain cannot be asked about it now' : s.is === 'unread' ? 'the record this device keeps of it cannot be read now' : s.is === 'part' ? 'it landed in part' : 'it can still land'}; not sent`));
          me.run = run; me.step = step; me.call = me.out = undefined; me.lost = s.lost;
          let threw: { e: unknown } | undefined;
          try { await runStep(at, me, list[step], step, s.is !== 'none'); } catch (e) { if (e instanceof CallCancelledError && !me.out) return no(adviceForError(e, ctx), e); threw = { e }; }
          const r = await (me.out as Promise<CallOutcome> | undefined)?.catch(() => undefined), x = r && landed(me.run, r);
          if (r && !x && run.privateStateId === undefined) await fill(me).catch(() => {}); // how it stands now (the wallet refused it): a backup brings that too
          run = me.run; me.call = undefined;
          if (x) { if (r.earlier && (r.ok || r.earlier.firstInput)) beside.set(i, r.earlier); me.run = run = await finish(address, run, { step, ...x }, !r.ok && (r.error instanceof PendingCallError || r.error instanceof RefusedCallLandedError) ? r.error.settled : undefined); }
          if (threw) throw threw.e; // the app's own function: what is done is written down
          if (!r) throw new Error(`call-guard/start: steps(): step ${i + 1} ('${step}') made no call; each step makes one call of the contract it is given (c.callTx, c.callTxWith, c.batch). Another contract has a steps() of its own, after this one`);
          if (!x) return no({ ...(r as Failure), ...((r as Failure).status === 'already-done' ? { status: 'not-sent', sendAgain: true, advice: stepsAdvice(ctx, 'other', run.done.length, run.of) } : {}) }, (r as Failure).error); // I392: that was another request, told now: "already done" is said of these steps only when all of them are
          } finally { leave(); }
        }
        if (run.told < run.of) await save(address, { ...run, told: run.of }).catch(() => {});
        const first = [...beside.values()].reverse().find((e) => e.firstInput) ?? (been ? doneBefore() : undefined); return { ok: true, results: given(run, beside).slice(0, names.length), ...(first ? { earlier: first } : {}) };
      } finally { active.delete(me); }
    }
  }

  async function forget(address: string, id?: string): Promise<void> {
    for (const g of (await read(address))?.going ?? []) if (g.txIds && (id === undefined || g.id === id)) {
      if ((await d.chain.observe(g.txIds)).found?.status !== 'FailFallible') continue;
      over.add(g.id); const run = await read(address); if (run) await save(address, { ...run, going: run.going.filter((x) => x.id !== g.id) });
    }
  }
  /** What a person is told of steps nobody is at: how far they are. Nothing while the guard still has one (its own row says "checking"). */
  async function look(address: string): Promise<Recovery | null> {
    let run = await read(address, true); if (!run) return null; await marks(run); if (run.told >= run.of) return null;
    if (run.done.length < run.of && run.going.length) {
      const s = await stand(address, run).catch(() => null); if (!s) return null; run = s.run; if (s.is === 'open' || s.is === 'offline' || s.is === 'unread') return null;
      if (s.is === 'landed') run = await finish(address, run, doneBy(s.by, s.r?.entry), s.r); // (one that never landed stays in the record until the next press: covers())
    }
    const { done: { length: done }, of, name, contractAddress, privateStateId } = run, r = run; if (done <= run.told) return null;
    return { key: address, outcome: 'stored', detail: `${done} of ${of} steps are done`, sendAgain: done < of, advice: stepsAdvice(ctx, done < of ? 'left' : 'done', done, of), pressedAt: run.at, steps: { name, contractAddress, ...(privateStateId === undefined ? {} : { privateStateId }), done, of },
      // only what the person knows of: since this row was made another press may have gone on (not written: it is told once more)
      acknowledge: async () => { await vault.update<Run>(address, STEPS, (p) => ({ ...p ?? r, told: Math.max(p?.told ?? 0, done) })).catch(() => {}); } };
  }
  async function lookAll(): Promise<Recovery[]> {
    const rows: Recovery[] = [];
    for (const address of await recorded()) {
      const row = await d.locks.request(lockOf(address), { mode: 'exclusive', ifAvailable: true }, async (lock) => (lock ? look(address) : null)).catch(() => null); // a press, here or in another tab, says it itself
      if (row) rows.push(row);
    }
    return rows;
  }
  let looking: Promise<unknown> = Promise.resolve();
  return {
    steps, /** When the steps were called, where this is the call that one of them makes. Asked before anything is waited for. */ inside: (): number | undefined => (own ? ownSince : undefined), mayPress, begun, handing, ahead, clear,
    /** I352: for a press that was turned away because another tab is at these steps: when that one is through, and how far they are then. null: a call of it is still checked. */
    elsewhere: (at: Pick<Joined, 'contractAddress' | 'privateStateId'>, name: string) => { const place = placeOf(at as At, name); place.catch(() => {}); return {
      first: async () => d.locks.request(`${lockOf(await place)}:press`, { mode: 'shared' }, () => {}),
      row: async (): Promise<Recovery | null> => { const address = await place; return d.locks.request(lockOf(address), { mode: 'exclusive' }, async () => {
        const left = await look(address), was = await read(address), run = was && await went(address, was), n = run?.done.length ?? 0, row = { key: address, steps: { name, contractAddress: at.contractAddress.toLowerCase(), ...(at.privateStateId === undefined ? {} : { privateStateId: at.privateStateId }), done: n, of: run?.of ?? 0 } }; if (left) return left;
        if (run && n >= run.of) return { ...row, outcome: 'stored', detail: 'another tab did these steps', sendAgain: false, firstInput: true, advice: ((a) => ({ ...a, text: `${a.text} ${SAY.stepsBefore[ctx.lang]}` }))(stepsAdvice(ctx, 'done', n, run.of)) /* I682 */, pressedAt: run.at };
        return run?.going.some((g) => g.txIds) ? null : { ...row, outcome: 'busy', detail: 'the other tab is through with these steps; what was pressed here did nothing', sendAgain: true, advice: otherTabDone(ctx, false) };
      }); },
    }; },
    /** I244: the person has ended this call, which landed in part: the step is not done by it, and the next press makes it anew. (One that landed whole is done: the chain says so.) */
    forget: async (id: string): Promise<void> => { for (const address of await recorded()) await forget(address, id); },
    /** Is this journal entry a call of steps of this page? */
    /** A step of this page is at its call on this private state. */
    at: (address: string, id: string | undefined): boolean => [...active].some((me) => !!me.call && me.run.contractAddress === address.toLowerCase() && me.run.privateStateId === id),
    has: (id: string): boolean => [...active].some((me) => !!me.call && me.run.going.some((g) => g.id === id)),
    /** Two devices each have a record of these steps. true: all that the one here has is in the other one too: the other one counts (I399). */
    async yields(address: string, here: unknown, there: unknown): Promise<boolean> {
      const a = here as Run | null, b = there as Run | null; if (a?.v !== 1 || b?.v !== 1) return false; const es = await d.entries();
      // (never went from here; or its step is done there by another call: the journal here has it still, and says what becomes of it)
      return covers(b, (await went(address, a)), (g, next) => !!(next && same(b, a, g, next)) || (!g.txIds && !es.some((e) => e.id === g.id && e.txIds?.length)));
    },
    /** I383: the other way round. true: the backup's brings nothing. */
    async keeps(here: unknown, there: unknown): Promise<boolean> {
      const a = here as Run | null, b = there as Run | null; if (a?.v !== 1 || b?.v !== 1) return false;
      // (none of it had gone when that was written, and that step is done here, or I882: a call of this device for it went: that other one names nothing the chain could be asked about)
      return covers(a, b, (g) => !g.txIds && (a.done.length > b.done.length || a.going.some((x) => !!x.txIds && same(a, b, x, g))));
    },
    /**
     * I421: each of the two is as far as the other one, and knows of a call for the next step that the other one does not know. There is nothing for a person to choose: the record here takes the
     * other one's calls in, and nothing of the step is sent while more than one of them can land (I400, another()). Without private state only: with one, the state itself says
     * which of the two it is. Not while a request of this device holds the restore (start/index.ts): a press gives that one up first, or both would be waited for until their time.
     */
    async both(address: string, here: unknown, there: unknown): Promise<boolean> {
      const b = there as Run | null, fits = (a: Run | null): boolean => a?.v === 1 && b?.v === 1 && a.privateStateId === undefined && b.privateStateId === undefined && a.done.length === b.done.length && a.done.every((x, i) => same(a, b, x, b.done[i])); if (!fits(here as Run | null)) return false;
      let now: Run | null = null, put = false; for (const g of b!.going) over.delete(g.id); // (one that this page stopped: the other device may have sent it since, I364)
      // I700: asked of the record as it is by now: another tab at these very steps writes there meanwhile, and that is nothing for a person to decide
      await vault.update<Run>(address, STEPS, (p) => { now = p; put = fits(p); return put ? merge(p, b!) : p!; }); return put || this.keeps(now, there);
    },
    /** Rows of every piece of work that is not finished, or was with nobody looking. Asked twice at once (recover() and the watch): one after the other, or the second would pass over what the first one holds. */
    settleAll: (): Promise<Recovery[]> => { const mine = looking.then(lookAll); looking = mine.catch(() => {}); return mine; },
    /** A call that landed as one of these steps: told as "2 of 3", not once more by itself. (A refused one that landed beside the one that did the step is told.) */
    covers: ({ outcome, reason, entry }: SettleResult): boolean => outcome === 'stored' && reason !== 'double-landing' && !!entry && [...ids.values()].some((of) => of.has(entry.id) || !!entry.txIds?.some((t) => of.has(t))),
    /** The next step did not go, and one of `rows` says "1 of 3, press again to go on": that is the same thing, said better. Or it was still checked, and landed by the time that row was made (I300). */
    said: ({ outcome, entry }: SettleResult, rows: readonly Recovery[]): boolean => !!entry && rows.some((r) => (outcome === 'pending' || (outcome === 'dropped' && r.sendAgain)) && ids.get(r.key)?.has(entry.id)),
  };
}
