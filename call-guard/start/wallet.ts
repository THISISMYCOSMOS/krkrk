// call-guard/start: the wallet's windows, and what the wallet said (INVARIANTS I171, I172).
//
// I171, one window at a time. Measured with Lace 2.5.3 on a devnet (test/lace/real/overlap.cjs, 2026-12-26, 12 of 12): two approvals asked
// for at once, from one tab or two: the FIRST never gets an answer any more, whatever the person does in its window, and only the last
// one asked counts. So all balancing of this site stands in one line: one Web Lock for all its tabs, contracts and requests, deployments
// and key changes too. Submitting does not: it opens no window in Lace, and Lace answers it when the block is final (18 s).
//   - A tab that dies lets go by itself (the browser frees its lock); a request that was cancelled lets go at once.
//   - A wallet that never answers keeps the line for HOLD_MS at most: then the next one asks. Its own request goes on waiting for its answer
//     (with cancel, I54): nothing here ends it, and nothing here ever calls it refused.
//   - Whoever waits asks all the same after WAIT_MS, and where the lock itself fails: the line only ever delays, it never stops a request.
import { NotSentError } from '../src/browser.ts';
import type { LockManagerLike } from '../vault/index.ts';

/** One name for the whole site: Web Locks are per origin, and the wallet sees the origin, not the app's name. */
export const LINE = 'call-guard:wallet-window';
/** Two minutes with one window is what a person gets while another request waits (the row that says so has cancel too). */
export const HOLD_MS = 120_000;
export const WAIT_MS = 10 * 60_000;
/** A wait shorter than this is not told: a wallet that opens no window (one inside the app) is through by then. */
const TELL_MS = 700;

/** What a call tells the line: whether it is waiting for another one now, and when it is over (cancelled) before its turn came. */
export interface Turn { waits(on: boolean): void; over: Promise<unknown> }
export type WalletTurn = <T>(ask: () => Promise<T>, turn: Turn) => Promise<T>;

export function walletLine(locks: LockManagerLike | undefined, t: { holdMs?: number; waitMs?: number; tellMs?: number } = {}): WalletTurn {
  const holdMs = t.holdMs ?? HOLD_MS, waitMs = t.waitMs ?? WAIT_MS, tellMs = t.tellMs ?? TELL_MS;
  return <T>(ask: () => Promise<T>, turn: Turn): Promise<T> => new Promise<T>((ok, no) => {
    let asked = false, over = false, told = false; let answered: Promise<unknown> = Promise.resolve();
    const timers: ReturnType<typeof setTimeout>[] = []; const later = (ms: number, f: () => void) => { const x = setTimeout(f, Math.min(ms, 2 ** 31 - 1)); timers.push(x); return x; };
    const clear = () => { for (const x of timers.splice(0)) clearTimeout(x); };
    /** The wallet is asked, once: on its turn, or without one when the line cannot be had. */
    const go = () => {
      if (asked || over) return; asked = true; clear();
      if (told) turn.waits(false);
      let p: Promise<T>; try { p = Promise.resolve(ask()); } catch (error) { p = Promise.reject(error); }
      answered = p.then(ok, no);
    };
    const gone = turn.over.then(() => { over = true; clear(); no(new Error('call-guard/start: this request ended while it waited for its turn at the wallet')); }, () => {});
    /** Holds the lock until the wallet answered, the request is over, or it has had its time. */
    const mine = async () => { if (asked || over) return; go(); let x: ReturnType<typeof setTimeout> | undefined; const long = new Promise((r) => { x = setTimeout(r, holdMs); }); (x as { unref?: () => void } | undefined)?.unref?.(); await Promise.race([answered, gone, long]); clearTimeout(x); };
    void (async () => {
      if (!locks) return go();
      if (await locks.request(LINE, { mode: 'exclusive', ifAvailable: true }, async (free) => { if (free) await mine(); return !!free; })) return;
      if (over) return;
      later(tellMs, () => { if (!asked && !over) { told = true; turn.waits(true); } }); later(waitMs, go);
      await locks.request(LINE, { mode: 'exclusive' }, mine);
    })().catch(go);
  });
}

/** A key change or a deployContract() of the app's own that was cancelled while it waited for its turn. Nothing was sent. */
export class TurnCancelledError extends NotSentError { constructor() { super('call-guard/start: cancelled while it waited for the wallet; not sent'); this.name = 'TurnCancelledError'; } }
/**
 * walletProvider for what goes to the wallet outside a guarded call (a key change, the app's own deployContract() with cg.providers):
 * its balancing stands in the same line. waits: it does, with the way to give up; gives back what ends that row. said: what the wallet
 * threw last, itself: midnight-js passes on a copy without its code.
 */
export function inLine(wallet: any, turn: WalletTurn, waits: (cancel: () => Promise<void>) => () => void): { wallet: any; said: () => unknown } {
  if (typeof wallet?.balanceTx !== 'function') return { wallet, said: () => undefined };
  let said: unknown;
  const balanceTx = async (...a: unknown[]) => {
    said = undefined; let stop!: () => void, stopped = false, row: (() => void) | undefined; const over = new Promise<void>((r) => { stop = r; });
    const waiting = (on: boolean) => { if (on) row = waits(async () => { stopped = true; stop(); }); else { row?.(); row = undefined; } };
    try { return await turn(() => wallet.balanceTx(...a), { waits: waiting, over }); }
    catch (error) { throw said = stopped ? new TurnCancelledError() : error; }
    finally { waiting(false); }
  };
  // (its other methods run on itself: a class with private fields)
  return { wallet: new Proxy({}, { has: (_, k) => k in wallet, get: (_, k) => (k === 'balanceTx' ? balanceTx : typeof wallet[k] === 'function' ? wallet[k].bind(wallet) : wallet[k]) }), said: () => said };
}

/** The error of the DApp connector (@midnightntwrk/dapp-connector-api 4.x APIError) behind `e`: itself or one of its causes, at most 5 deep. */
export function connectorError(e: unknown): { code: string; words: string } | undefined {
  let x = e as { type?: unknown; code?: unknown; reason?: unknown; message?: unknown; cause?: unknown } | null | undefined;
  for (let i = 0; x && typeof x === 'object' && i < 5; x = x.cause as typeof x, i++) if (x.type === 'DAppConnectorAPIError' && typeof x.code === 'string') return { code: x.code, words: `${String(x.reason ?? '')} ${String(x.message ?? '')}` };
  return undefined;
}
export type WalletSaid = 'no' | 'locked' | 'not-allowed' | 'disconnected' | 'invalid';
/**
 * I172: what it means, in one word; undefined: it does not say (InternalError, InsufficientFunds, a code of a later version): the
 * other rules hold. Lace 2.5.3 answers everything with Rejected while it is locked, and InvalidRequest for a site it does not know (any more): its words
 * tell these from a person's "no" and from a mistake of the app. Words never say whether something was sent: only the step does.
 */
export function walletSaid(e: unknown): WalletSaid | undefined {
  const x = connectorError(e);
  switch (x?.code) {
    case 'Rejected': return /\b(un)?lock(ed)?\b/i.test(x.words) ? 'locked' : 'no';
    case 'PermissionRejected': return 'not-allowed';
    case 'Disconnected': return 'disconnected';
    case 'InvalidRequest': return /\bun-?authori[sz]ed\b|\bnot authori[sz]ed\b/i.test(x.words) ? 'not-allowed' : 'invalid';
    default: return undefined;
  }
}
