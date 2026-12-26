// call-guard/start: several calls that belong together ("reveal the price, take the item, take the money"), gone on with after a cut
// (INVARIANTS I187-I189). Calls guarded one by one and pressed again from the start do not do it (test/steps.probe.ts, nine cuts): the
// contract refuses the first one for ever, or takes it a second time. What is missing is only which of them landed:
//   I187  a step is done when the chain shows it: by the outcome of its call, or by the transaction ids that were written down before
//         the wallet had them. Which call the step under way is, is written down before the journal has that call. The record is in the
//         vault: encrypted, in every backup, and what is done in it stays done;
//   I188  a step is called only when the one before it is done. One that was cut off is settled first, by the guard, as any call is;
//   I189  nothing is called by itself: a step that failed or never landed goes at the next press, with those after it.
import { batchName, NotSentError, PendingCallError, type ChainReader, type EntryInfo, type JournalEntry, type JournalStore, type OpenSpec, type SettleResult } from '../src/browser.ts';
import { batchArgs } from '../src/batch.ts';
import { requestOf, sameRequest, type Request } from '../src/core/request.ts';
import { wasTaken } from '../src/core/types.ts';
import { givenResult, recordResult, type RecordedResult } from '../src/core/result.ts';
import { H, type LockManagerLike, type Vault } from '../vault/index.ts';
import { adviceForError, adviceForOutcome, statusOf, stepsAdvice, type Advice, type AdviceContext, type CallStatus } from './advice.ts';
import type { CallOutcome, Joined, Recovery } from './index.ts';

/** The id of a record of steps in the vault. */
export const STEPS = '(steps)';

/** One step: makes ONE call of the contract it is given, and gives back what that call answered. */
export type Step = (contract: Pick<Joined, 'callTx' | 'callTxWith' | 'batch'>) => Promise<CallOutcome>;
/** What a step that is done returned, now or at an earlier press. resultMissing: why there is no result (Recovery.resultMissing; 'elsewhere': another device did it). */
export interface StepResult { txId?: string; result?: unknown; resultMissing?: 'not-recorded' | 'not-encodable' | 'not-stored' | 'elsewhere'; /** CallOutcome.earlier of this step's call, at this press only. */ earlier?: Recovery }
/** ok: false: `step` (from 1) of `of` is the one it stopped at, with that call's own advice; `results` are of the steps before it. sendAgain: these steps can be pressed again; those that are done are not called. */
export type StepsOutcome =
  | { ok: true; results: StepResult[]; /** As in CallOutcome, of the last one of them: the backup has not all of it. */ backup?: 'behind' }
  | { ok: false; step: number; of: number; results: StepResult[]; status: CallStatus; sendAgain: boolean; advice: Advice; error: unknown; earlier?: Recovery; /** As in CallOutcome. */ setUp?: () => void; backup?: 'behind' };

export interface StepsDeps {
  name: string; ctx: AdviceContext; vault: Vault; locks: LockManagerLike; chain: ChainReader; ttlMarginMs: number;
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
}

/** One call of the step under way. id: of its journal entry on the device that made it; without txIds nothing of it was handed over. entry: only without private state, where a backup does not carry the journal's entry (I56). */
interface Call { id: string; txIds?: string[]; ttl?: number; result?: RecordedResult; entry?: JournalEntry }
type Sent = Call & { txIds: string[]; ttl: number };
interface Done { id?: string; txId?: string; result?: RecordedResult; elsewhere?: true }
/** going: the calls made for step done.length + 1, more than one after a refusal. told: how many steps the person knows of. */
interface Run { v: 1; name: string; contractAddress: string; privateStateId?: string; of: number; at: string; done: Done[]; going: Call[]; told: number }
/** Vault record 'steps', this device's own (no backup has it): by place, the call that is in the record and with nobody yet (as `unsent` of start/transfer.ts). */
interface Ahead { v: 1; at: Record<string, string> }
/** The steps this page is at. call: what the step under way asked for. */
interface Press { address: string; run: Run; call?: Request; out?: Promise<CallOutcome>; /** What of it the guard of this device does not know. */ lost?: Sent[] }
type At = Pick<Joined, 'contractAddress' | 'privateStateId' | 'callTx' | 'callTxWith' | 'batch'>;
type Failure = Extract<CallOutcome, { ok: false }>;
const named = (name: string, message: string) => Object.assign(new NotSentError(`call-guard/start: ${message}`), { name });

/** The guard's journal, that says what it is about to have. */
export const noted = (journal: JournalStore, before: (e: JournalEntry) => Promise<void>): JournalStore => new Proxy({} as JournalStore, { has: (_, k) => k in journal,
  get: (_, k) => { const v = (journal as any)[k]; return typeof v !== 'function' ? v : k === 'create' ? async (e: JournalEntry) => { await before(e); return journal.create(e); } : v.bind(journal); } });

export function createSteps(d: StepsDeps) {
  const { vault, ctx } = d;
  /** The same on every device of this account, so that a backup carries it over; does not show the name. */
  const placeOf = (at: At, name: string) => H(['call-guard steps', vault.scope, at.contractAddress.toLowerCase(), at.privateStateId ?? null, name]);
  const lockOf = (address: string) => `call-guard-start:${d.name}:steps:${vault.scope}:${address}`;
  const active = new Set<Press>(), /** What could not be written, only that: another tab may have gone on since. */ kept = new Map<string, Run>(), /** By place: the entry ids and transaction ids of its steps. What became of those is told by these steps. */ ids = new Map<string, Set<string>>();

  /** Both are true: a step that is done stays done (I187). */
  const merge = (p: Run | null | undefined, r: Run): Run => {
    if (!p || p.of !== r.of) return r;
    const { done, going } = p.done.length > r.done.length ? p : r; return { ...r, done, going, told: Math.max(p.told, r.told) };
  };
  const read = async (address: string): Promise<Run | null> => {
    const x: any = await vault.forContract(address).get(STEPS), mine = kept.get(address), run = x?.v === 1 ? (mine ? merge(x, mine) : x as Run) : mine ?? null;
    if (run) note(address, run); return run;
  };
  const note = (address: string, run: Run) => { ids.set(address, new Set([...run.done, ...run.going].flatMap((x) => [x.id, (x as Done).txId, ...((x as Call).txIds ?? [])]).filter((id) => id !== undefined))); };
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
      return { id: e.id, txIds: [...e.txIds], ttl: Date.parse(e.ttl), ...(e.result ? { result: e.result } : {}), ...(run.privateStateId === undefined ? { entry: e } : {}) };
    });
    return JSON.stringify(going.map(brief)) === JSON.stringify(run.going.map(brief)) ? run : { ...run, going };
  }
  const brief = (g: Call) => [g.id, g.txIds, g.entry && [g.entry.refused, g.entry.refusedBy, g.entry.slot, g.entry.passedBy, g.entry.passedRefused, !!g.entry.tx]];
  /**
   * Called before the journal has a new call (noted(), below): from its journal entry on the guard may send it again by itself, also
   * after the page died (I47). Not written (a full disk): it throws, and nothing is journaled or sent.
   */
  async function begun(e: JournalEntry): Promise<void> {
    if (e.slot === undefined && e.landed === undefined) for (const me of active) if (me.call && here(e, me.run) && sameRequest(e, me.call) !== false && !me.run.going.some((g) => g.id === e.id))
      me.run = await save(me.address, { ...me.run, going: [...me.run.going, { id: e.id }] });
  }
  /**
   * Before the envelope of a call without private state is written (I162): no backup carries its journal entry (I56), so the record says which
   * transaction it is before that. next: the entry as it is journaled next. Gives back where the record is, and what to call once the envelope is
   * there: from then on it may have gone. undefined: no step. Not written: it throws, and nothing goes.
   */
  async function ahead(next: JournalEntry): Promise<{ address: string; goes: () => Promise<unknown> } | undefined> {
    for (const me of active) if (me.call && me.run.going.some((g) => g.id === next.id)) {
      const call = me.call; await mark(me.address, next.id); me.run = await save(me.address, await filled(me.run, next));
      return { address: me.address, goes: async () => { if (me.call === call) await mark(me.address); } }; // (cancelled meanwhile: it stays with nobody)
    }
    return undefined;
  }
  const mark = (address: string, id?: string) => vault.record<Ahead>('steps', (k) => { if (k?.at[address] === id) return undefined; const { [address]: _, ...others } = k?.at ?? {}; return { v: 1, at: { ...others, ...(id === undefined ? {} : { [address]: id }) } }; });
  /** Without the call that never went from here: the page died, or it was stopped, while its envelope was being written. */
  async function went(address: string, run: Run): Promise<Run> {
    const id = run.going.length ? (await vault.record<Ahead>('steps'))?.at[address] : undefined;
    if (id === undefined || !run.going.some((g) => g.id === id) || (await d.entries()).some((e) => e.id === id && e.txIds?.length)) return run;
    return { ...run, going: run.going.filter((g) => g.id !== id) };
  }
  /** Called for every call of this page when its journal entry is 'submitting' and nothing has gone out: writes down which transactions those are. Never throws: the journal has them, and the next look at the record takes them from there. */
  async function handing(only?: Press): Promise<void> {
    for (const me of only ? [only] : active) if (me.call) try { const run = await filled(me.run); if (run !== me.run) me.run = await save(me.address, run); } catch { /* as above */ }
  }
  /**
   * This very request, in the journal already (another button of the app made it, and nobody was told of it): it is this step.
   * Written down first, because the guard tells of it only once. A call of other steps is not this one.
   */
  async function found(me: Press): Promise<void> {
    const es = (await d.entries()).filter((e) => e.txIds?.length && e.ttl && here(e, me.run) && sameRequest(e, me.call!) === true && ![...me.run.done, ...me.run.going].some((x) => about(e, x))); if (!es.length) return;
    const others = (await Promise.all((await recorded()).filter((a) => a !== me.address).map(read))).filter((x): x is Run => !!x), mine: Call[] = [];
    for (const e of es) {
      const run = others.find((x) => [...x.done, ...x.going].some((y) => about(e, y)));
      if (!run) mine.push({ id: e.id }); else if (e.landed !== undefined && run.done.some((y) => about(e, y))) await d.tell(e.key, e.id); // (those are done with it)
    }
    if (mine.length) me.run = await save(me.address, await filled({ ...me.run, going: [...me.run.going, ...mine] }));
  }

  /** How the step under way stands. none: nothing of it can land. open: the guard has it, and holds the step until it is settled. aside: the guard has it, and another request went past it: a press goes on with it (I174). lost: nobody has it, and it could still land. part: it landed in part. run: with what the journal knew of it. */
  async function stand(address: string, was: Run): Promise<{ run: Run } & ({ is: 'none' | 'open' | 'aside' | 'lost' | 'part' | 'offline'; lost?: Sent[] } | { is: 'landed'; by: Call; r?: SettleResult })> {
    was = await went(address, was); if (!was.going.length) return { is: 'none', run: was };
    const now = await filled(was), run = now === was ? was : await save(address, now), rs = await d.settle(), left = new Set<'open' | 'aside' | 'part' | 'offline'>(), lost: Sent[] = [];
    for (const by of run.going) {
      const r = rs.find((x) => x.entry && about(x.entry, by));
      if (r?.outcome === 'stored') return { is: 'landed', by, r, run };
      if (r) {
        if (r.outcome !== 'dropped') left.add(r.outcome === 'pending' && r.entry!.slot && wasTaken(r.entry!) ? 'aside' : 'open');
        continue;
      }
      if (!by.txIds) continue; // the journal has let go of it, and it had not been handed over
      // it landed and the page died before that was written here, its time is over, or it came with a backup without its entry
      try {
        await vault.checkNetwork(); const { found, time } = await d.chain.observe(by.txIds);
        if (found?.status === 'SucceedEntirely') return { is: 'landed', by, run };
        if (found?.status === 'FailFallible' && !by.entry) left.add('part'); // (with its entry the guard says what became of it)
        else if (found?.status === 'FailFallible' || (!found && !(time.getTime() > by.ttl! + d.ttlMarginMs))) lost.push(by as Sent);
      } catch { left.add('offline'); }
    }
    return { is: left.has('offline') ? 'offline' : left.has('part') ? 'part' : lost.length ? 'lost' : left.has('open') ? 'open' : left.has('aside') ? 'aside' : 'none', lost, run };
  }
  /** The step under way is done; only after that is written is the guard's mark of it taken away, or the next step could be taken for this one. */
  async function finish(address: string, run: Run, x: Done, r?: SettleResult): Promise<Run> {
    try { run = await save(address, { ...run, done: [...run.done, x], going: [] }); } catch { return kept.get(address)!; } // (after a cut the chain is asked again)
    if (r?.entry && r.journal !== 'removed') await d.tell(r.key, r.entry.id).catch(() => {});
    return run;
  }
  const doneBy = (by: Call, e?: Pick<EntryInfo, 'txIds'>, result = by.result): Done => { const txId = by.txIds?.[0] ?? e?.txIds?.[0]; return { id: by.id, ...(txId ? { txId } : {}), ...(result ? { result } : {}) }; };
  const given = (run: Run, beside?: Map<number, Recovery>): StepResult[] => run.done.map((x, i) => {
    const v = x.elsewhere ? { known: false as const, why: 'elsewhere' as const } : givenResult(x.result), e = beside?.get(i);
    return { ...(x.txId ? { txId: x.txId } : {}), ...(v.known ? { result: v.value } : { resultMissing: v.why }), ...(e ? { earlier: e } : {}) };
  });

  /** The answer of the call of the step under way as a step that is done, or null: it is not. */
  function landed(run: Run, r: CallOutcome): Done | null {
    if (r.ok) { const txId = (r.result as { txId?: string }).txId; return { ...(txId ? { txId } : {}), result: recordResult(r.result.result) }; }
    if (r.status !== 'already-done') return null;
    if (r.advice.code === 'done-elsewhere') return { elsewhere: true };
    const s = r.error instanceof PendingCallError ? r.error.settled : undefined, by = s?.entry && s.outcome === 'stored' && run.going.find((g) => about(s.entry!, g)); if (!by) return null; // another request, told now: the next press goes on
    return doneBy(by, s.entry, by.result ?? (r.earlier && 'result' in r.earlier ? recordResult(r.earlier.result) : undefined));
  }
  const failed = (error: unknown): Failure => ({ ok: false, ...adviceForError(error, ctx), error });
  const stop = (e: Pick<JournalEntry, 'id' | 'circuitId'>, what: string): Failure => failed(new PendingCallError(e, what));
  /** Nothing was sent: the record, or the journal, could not be read or written. */
  const unsent = (error: unknown): Failure => failed(new NotSentError(`call-guard/start: steps(): ${String((error as Error | undefined)?.message ?? error)}; not sent`, { cause: error }));
  /** What a step gets: the contract, for one call. */
  function view(at: At, me: Press, open: boolean): Parameters<Step>[0] {
    const one = (circuitId: string, args: readonly unknown[], go: () => Promise<CallOutcome>) => {
      if (me.out) throw new Error('call-guard/start: steps(): one call in each step (batch() puts several into one transaction)');
      const call = me.call = requestOf(circuitId, args), other = [...active].find((o) => o !== me && o.call && o.run.contractAddress === me.run.contractAddress && o.run.privateStateId === me.run.privateStateId && o.call.circuitId === circuitId && o.call.text === call.text);
      return me.out = (async () => { if (other) return stop({ id: other.address, circuitId }, 'other steps of this page are making the very same call right now; not sent'); const no = me.run.privateStateId === undefined ? await d.gate?.(open) : null; if (no) return no; try { await found(me); } catch (error) { return unsent(error); } return (open ? await another(me, args) : null) ?? go(); })();
    };
    const each = (fs: Joined['callTx']): Joined['callTx'] => Object.freeze(Object.fromEntries(Object.entries(fs).map(([c, f]) => [c, (...args: unknown[]) => one(c, args, () => f(...args))])));
    return { callTx: each(at.callTx), callTxWith: (o) => each(at.callTxWith(o)), batch: (calls, o) => { const list = (calls ?? []).map((c) => ({ circuitId: c?.circuit, args: c?.args })); return one(batchName(list), batchArgs(list), () => at.batch(calls, o)); } };
  }
  /**
   * I188: a step pressed with other arguments would pass its own open call: without private state the guard lets different requests go
   * side by side, and with it one that the wallet took and then refused to send once more lets another request past (I47, I174). And
   * without private state, what a backup brought here without its entry (I56) is given to this guard first, which then waits for it,
   * sends it again or goes past it as it would have on the other device. It is done at a press: the arguments name its place (they are not kept).
   */
  async function another(me: Press, args: readonly unknown[]): Promise<Failure | null> {
    // (a refused one that a later one went past comes first, as when a backup carries them: I151)
    for (const g of me.run.privateStateId !== undefined ? [] : [...me.lost ?? []].sort((a, b) => Number(!!b.entry?.slot) - Number(!!a.entry?.slot))) {
      const e = g.entry, bytes = e?.tx ?? e?.carriedTx; if (!e || sameRequest(e, me.call!) !== true) return stop(e ?? { id: g.id, circuitId: me.call!.circuitId }, 'this step was sent before, on another device, and it is not known yet whether it landed; not sent');
      try {
        await d.open({ phase: 'submitted', id: e.id, contractAddress: me.run.contractAddress, circuitId: e.circuitId, args, txIds: e.txIds!, ttl: e.ttl!, createdAt: e.createdAt, ...(e.era !== undefined ? { era: e.era } : {}), ...(e.result !== undefined ? { result: e.result } : {}), ...(e.fallibleIn ? { fallibleIn: e.fallibleIn } : {}),
          ...(e.refused ? { refused: e.refused, ...(e.refusedBy ? { refusedBy: e.refusedBy } : {}), ...(wasTaken(e) ? { taken: true as const } : {}) } : bytes ? { tx: bytes } : {}), ...(e.slot !== undefined ? { aside: e.passedBy ? { passedBy: e.passedBy } : {} } : {}), ...(e.passedRefused?.length ? { passedRefused: e.passedRefused } : {}) });
      } catch (error) { return failed(error); }
    }
    let es: readonly JournalEntry[]; try { es = await d.entries(); } catch (error) { return unsent(error); }
    const e = es.find((x) => (!x.refused || wasTaken(x)) && x.landed === undefined && me.run.going.some((g) => about(x, g)) && sameRequest(x, me.call!) === false);
    return e ? stop(e, 'this step was sent before with other arguments and is not settled; not sent') : null;
  }

  async function steps(at: At, name: string, list: readonly Step[]): Promise<StepsOutcome> {
    if (typeof name !== 'string' || !name.trim()) throw new Error("call-guard/start: steps(name, [...]): name is your own name for this one piece of work ('settle:' + auctionId), the same at every press of it");
    if (!Array.isArray(list) || !list.length || list.some((f) => typeof f !== 'function')) throw new Error('call-guard/start: steps(name, [...]): a list of functions, each making one call: (c) => c.callTx.reveal(id)');
    const address = placeOf(at, name), beside = new Map<number, Recovery>();
    let run: Run = { v: 1, name, contractAddress: at.contractAddress.toLowerCase(), ...(at.privateStateId === undefined ? {} : { privateStateId: at.privateStateId }), of: list.length, at: new Date().toISOString(), done: [], going: [], told: 0 };
    const no = (r: { advice: Advice; sendAgain: boolean; status?: CallStatus; earlier?: Recovery; setUp?: () => void; backup?: 'behind' }, error: unknown): StepsOutcome =>
      ({ ok: false, step: Math.min(run.done.length + 1, run.of), of: run.of, results: given(run, beside), status: r.status ?? statusOf(r.advice.code), sendAgain: r.sendAgain, advice: r.advice, error, ...(r.earlier ? { earlier: r.earlier } : {}), ...(r.setUp ? { setUp: r.setUp } : {}), ...(r.backup ? { backup: r.backup } : {}) });
    // (a look holds lockOf() for a moment: waited for, and not taken for another press)
    return d.locks.request(`${lockOf(address)}:press`, { mode: 'exclusive', ifAvailable: true }, (lock) => (lock ? d.locks.request(lockOf(address), { mode: 'exclusive' }, () => press(true)) : press(false)));
    async function press(lock: boolean): Promise<StepsOutcome> {
      try { run = await read(address) ?? run; } catch (error) { return no(unsent(error), error); }
      if (!lock) { const error = new PendingCallError({ id: address, circuitId: name }, 'these steps are being done right now (this page or another tab); nothing was sent'); return no(adviceForError(error, ctx), error); }
      if (run.of !== list.length) return no({ advice: stepsAdvice(ctx, 'changed'), sendAgain: false }, named('StepsChangedError', `steps('${name}') was begun with ${run.of} steps and is called with ${list.length} now; not sent. Give other work another name`));
      const me: Press = { address, run }; active.add(me);
      try {
        // a mark of a step that is done (the page died between the two writes of finish()): an equal step after it would be held for it
        for (const e of await d.entries().catch(() => [])) if (e.landed !== undefined && run.done.some((x) => about(e, x))) await d.tell(e.key, e.id).catch(() => {});
        while (run.done.length < run.of) {
          let s: Awaited<ReturnType<typeof stand>>; try { s = await stand(address, run); } catch (error) { return no(unsent(error), error); } me.run = run = s.run;
          if (s.is === 'landed') { me.run = run = await finish(address, run, doneBy(s.by, s.r?.entry), s.r); continue; }
          // (with a private state its entry is in the journal, or came with the backup: where the guard does not hold the step for it, only the chain can say)
          if (s.is === 'offline' || s.is === 'part' || (s.is === 'lost' && run.privateStateId !== undefined)) return no(adviceForOutcome(({ offline: 'offline', part: 'undecidable', lost: 'pending' } as const)[s.is], undefined, ctx), named('StepsOpenError', `step ${run.done.length + 1} was sent before, and ${{ offline: 'the chain cannot be asked about it now', part: 'it landed in part', lost: 'it can still land' }[s.is]}; not sent`));
          me.run = run = s.is === 'none' ? { ...run, going: [] } : run; me.call = me.out = undefined; me.lost = s.lost;
          const i = run.done.length; let threw: { e: unknown } | undefined;
          try { await list[i](view(at, me, s.is !== 'none')); } catch (e) { threw = { e }; }
          const r = await (me.out as Promise<CallOutcome> | undefined)?.catch(() => undefined), x = r && landed(me.run, r);
          if (r && !x && run.privateStateId === undefined) await handing(me); // how it stands now (the wallet refused it): a backup brings that too
          run = me.run; me.call = undefined;
          if (x) { if (r.earlier && r.ok) beside.set(i, r.earlier); me.run = run = await finish(address, run, x); }
          if (threw) throw threw.e; // the app's own function: what is done is written down
          if (!r) throw new Error(`call-guard/start: steps(): step ${i + 1} made no call; each step makes one call of the contract it is given`);
          if (!x) return no({ ...(r as Failure), ...((r as Failure).status === 'already-done' ? { sendAgain: true } : {}) }, (r as Failure).error); // (that was another request: told now, and these steps are not done)
        }
        if (run.told < run.of) await save(address, { ...run, told: run.of }).catch(() => {});
        return { ok: true, results: given(run, beside) };
      } finally { active.delete(me); }
    }
  }

  /** What a person is told of steps nobody is at: how far they are. Nothing while the guard still has one (its own row says "checking"). */
  async function look(address: string): Promise<Recovery | null> {
    let run = await read(address); if (!run || run.told >= run.of) return null;
    if (run.done.length < run.of && run.going.length) {
      const s = await stand(address, run); run = s.run; if (s.is === 'open' || s.is === 'offline') return null;
      if (s.is === 'landed') run = await finish(address, run, doneBy(s.by, s.r?.entry), s.r); // (one that never landed stays in the record until the next press: covers())
    }
    const { done: { length: done }, of, name, contractAddress, privateStateId } = run, r = run; if (done <= run.told) return null;
    return { key: address, outcome: 'stored', detail: `${done} of ${of} steps are done`, sendAgain: done < of, advice: stepsAdvice(ctx, done < of ? 'left' : 'done', done, of), pressedAt: run.at, steps: { name, contractAddress, ...(privateStateId === undefined ? {} : { privateStateId }), done, of },
      acknowledge: async () => { await save(address, { ...r, told: done }); } };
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
    steps, begun, handing, ahead,
    /**
     * Two devices each have a record of these steps. true: what the one here has is in the other one too, but for calls that never went (the page
     * was closed in the middle of one, or it was stopped for the backup) or whose step is done there: the other one counts.
     */
    async yields(address: string, here: unknown, there: unknown): Promise<boolean> {
      const a = here as Run | null, b = there as Run | null; if (a?.v !== 1 || b?.v !== 1 || a.of !== b.of || a.done.length > b.done.length) return false;
      if (b.done.length > a.done.length) return true;
      const es = await d.entries(); return (await went(address, a)).going.every((g) => !g.txIds && !es.some((e) => e.id === g.id && e.txIds?.length));
    },
    /** Rows of every piece of work that is not finished, or was with nobody looking. Asked twice at once (recover() and the watch): one after the other, or the second would pass over what the first one holds. */
    settleAll: (): Promise<Recovery[]> => { const mine = looking.then(lookAll); looking = mine.catch(() => {}); return mine; },
    /** A call that landed as one of these steps: told as "2 of 3", not once more by itself. (A refused one that landed beside the one that did the step is told.) */
    covers: ({ outcome, reason, entry }: SettleResult): boolean => outcome === 'stored' && reason !== 'double-landing' && !!entry && [...ids.values()].some((of) => of.has(entry.id) || !!entry.txIds?.some((t) => of.has(t))),
    /** The next step did not go, and one of `rows` says "1 of 3, press again to go on": that is the same thing, said better. */
    said: ({ outcome, entry }: SettleResult, rows: readonly Recovery[]): boolean => outcome === 'dropped' && !!entry && rows.some((r) => r.sendAgain && ids.get(r.key)?.has(entry.id)),
  };
}
