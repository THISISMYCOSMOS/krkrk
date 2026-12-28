// call-guard/start: the app as it was before (createCallGuard, a journal and a store of its own) may still be open in another tab after this page has joined with
// join(spec, { adopt }) (INVARIANTS I344). It knows nothing of this page, and this page asked its journal only at that join: the same press went out twice. So
//   - its journal is looked at again at every press, and once more as the last thing before the bytes go (GuardOptions.lastLook): anything of this contract in it, and
//     nothing is sent;
//   - the locks its own calls take are held here for as long as a press of this page runs, so that it is turned away as by another tab of its own. In shared
//     mode: several tabs of this version do not stop each other;
//   - what it has finished since is seen by its store (adopt.ts, I210), at the press.
// Not to be had: a journal that cannot be read any more stops nothing (it was read at the join: the app may have deleted it), and an account named in a way nobody can
// guess here has another lock: then only the looks are left. docs/LIMITS.md says what remains.
import { NotSentError, keyOf, type JournalStore } from '../src/browser.ts';
import { callLockOf } from '../src/core/types.ts';
import { again as reads, JournalNotReadError, listAll } from '../src/core/again.ts';
import { requestOf, slotText } from '../src/core/request.ts';
import type { LockManagerLike } from '../vault/index.ts';
import { oldAppSent, oldCalls, type Advice, type AdviceContext } from './advice.ts';
import { answered } from './soon.ts';

/** A press that was stopped for the older version of the app: nothing of it went anywhere. */
export class OldAppError extends NotSentError {
  readonly advice: Advice;
  constructor(message: string, advice: Advice, cause?: unknown) { super(message, cause === undefined ? undefined : { cause }); this.name = 'OldAppError'; this.advice = advice; }
}
export interface At { contractAddress: string; privateStateId?: string }
interface Old { journal: JournalStore | null; again: () => Promise<JournalStore | null>; since?: () => Promise<unknown> }
/** How long a lock of the old app is asked for: its own looks hold it for moments, a call of it for minutes. */
const FREE_MS = 1_500, READ_MS = 5_000;

export function createBeside(d: { locks: LockManagerLike; scope: string; accountIds: readonly string[]; ctx: AdviceContext }) {
  const known = new Map<string, Old>(), whose = (at: At) => `${at.contractAddress.toLowerCase()} ${at.privateStateId ?? ''}`;
  /** The entries of this contract in the old journal; one that cannot be read tells nothing, and that it was readable at the join. One read that failed is asked again (I332); a journal that answers, with an entry in it that cannot be read, may hold this very request, as at the join (I280): counted. */
  const open = async (at: At, old: Old): Promise<number> => {
    const list = (j: JournalStore) => answered(listAll(j), 'the old journal', READ_MS); let part = false; const none = (e: unknown) => { part = e instanceof JournalNotReadError; return null; };
    let l; try { l = old.journal && await list(old.journal); } catch (e) { none(e); try { old.journal = await reads(old.again) ?? old.journal; l = old.journal && await list(old.journal); part = false; } catch (e) { l = part ? null : none(e); } } // (the app may have closed what it gave at the join)
    return l ? l.entries.filter((e) => e.contractAddress.toLowerCase() === at.contractAddress.toLowerCase()).length || l.unreadable.length : part ? 1 : 0;
  };
  const inTheWay = (n: number) => new OldAppError(`call-guard/start: the older version of this app (its journal, given by adopt) has ${n ? `${n} request${n > 1 ? 's' : ''} of this contract` : 'a request of this contract under way'}: it is open in another tab, or was used since this page joined. Not sent`, oldCalls(d.ctx, false, true));
  const look = async (at: At): Promise<void> => { const old = known.get(whose(at)); if (!old) return; const n = await open(at, old); if (n) throw inTheWay(n); };
  /** The names of the locks a call of the old app for this very request holds, as far as they can be known: under this account in every way it is written, or none. */
  const names = async (at: At, circuitId: string, args: unknown, requestId: string | undefined, j: JournalStore): Promise<string[]> => {
    const scopes = [undefined, ...d.accountIds], id = at.privateStateId;
    if (id !== undefined) return [...new Set(scopes.map((s) => callLockOf(keyOf(at.contractAddress, id, s))))].filter((k) => typeof j.hold === 'function' || k !== callLockOf(keyOf(at.contractAddress, id, d.scope))); // (that one the guard of this page takes itself; a journal with locks of its own has another)
    if (typeof j.tag !== 'function') return [];
    const r = requestOf(circuitId, args as unknown[], requestId); return Promise.all(scopes.map(async (s) => callLockOf(await j.tag!(slotText(s, at.contractAddress, r, true)))));
  };
  async function hold<T>(at: At, press: { circuitId: string; args?: unknown; requestId?: string }, fn: () => Promise<T>): Promise<T> {
    const old = known.get(whose(at)); if (!old) return fn();
    if (await old.since?.()) throw new OldAppError('call-guard/start: the older version of this app was used since this page joined, and its data went on from there: join(spec, { adopt }) again lets the person choose. Not sent', oldAppSent(d.ctx));
    await look(at); const j = old.journal; if (!j) return fn();
    const all = await answered(names(at, press.circuitId, press.args, press.requestId, j), 'the names of the old locks', READ_MS).catch(() => []), end = performance.now() + FREE_MS;
    /** false: whoever has it is a call of the old app, or (files, which know no shared lock) another process of this version. */
    const next = async (i: number): Promise<T> => {
      if (i === all.length) { await look(at); return fn(); }
      for (;;) {
        let r: { v: T } | null; const inside = async (): Promise<{ v: T }> => ({ v: await next(i + 1) });
        if (typeof j.hold === 'function') { const free = await reads(() => j.hold!(all[i])).catch(() => undefined); if (free === undefined) return next(i + 1); try { r = free && await inside(); } finally { await free?.().catch(() => {}); } }
        else r = await d.locks.request(`call-guard:${all[i]}`, { mode: 'shared', ifAvailable: true }, async (lock) => (lock ? inside() : null));
        if (r) return r.v;
        await look(at); if (performance.now() >= end) { if (typeof j.hold === 'function') return next(i + 1); throw inTheWay(0); }
        await new Promise((ok) => setTimeout(ok, 50));
      }
    };
    return next(0);
  }
  return {
    /** What adopt() gave: journal: its journal, asked for again with `again` when that one was closed. since: whether its data went on (null: no). */
    note(at: At, journal: JournalStore | null, again: Old['again']): void { const old = known.get(whose(at)); if (old) Object.assign(old, { journal, again }); else known.set(whose(at), { journal, again }); },
    watch(at: At, since: () => Promise<unknown>): void { const old = known.get(whose(at)); if (old) old.since = since; },
    look, hold,
    /** For recover(): what the old app has under way for the contracts of this page. */
    async rows(): Promise<{ address: string; advice: Advice }[]> { const out: { address: string; advice: Advice }[] = []; for (const [k, old] of known) { const address = k.split(' ')[0]; if (!out.some((x) => x.address === address) && await open({ contractAddress: address }, old)) out.push({ address, advice: oldCalls(d.ctx, false, true) }); } return out; },
  };
}
