// call-guard/start: the wallet's windows, and what the wallet said (INVARIANTS I171, I172).
//
// I171, one window at a time. Measured with Lace 2.5.3 on a devnet (test/lace/real/overlap.cjs, 2026-12-26, 12 of 12): two approvals asked
// for at once, from one tab or two: the FIRST never gets an answer any more, whatever the person does in its window, and only the last
// one asked counts. So all balancing of this site stands in one line: one Web Lock for all its tabs, contracts and requests, deployments
// and key changes too. Submitting does not: it opens no window in Lace, and Lace answers it when the block is final (18 s).
//   - A tab that dies lets go by itself (the browser frees its lock); a request that was cancelled lets go at once.
//   - A wallet that never answers keeps the line for HOLD_MS at most: then the next one asks. Its own request goes on waiting for its answer
//     (with cancel, I54): nothing here ends it, and nothing here ever calls it refused. It is told that its window is another one's now.
//   - Whoever waits does without its place in the queue after WAIT_MS, and where the lock itself fails: the line only ever delays, it never
//     stops a request. A window younger than HOLD_MS is left alone all the same, also by those: each window has a lock of its own, whose name
//     says until when (navigator.locks.query()). What ends a wait for good is the TTL of the transaction (I192, src/core/time.ts).
import { NotSentError } from '../src/browser.ts';
import { causesOf } from '../src/core/errors.ts';
import type { Timed } from '../src/core/time.ts';
import type { LockManagerLike } from '../vault/index.ts';

/** One name for the whole site: Web Locks are per origin, and the wallet sees the origin, not the app's name. */
export const LINE = 'call-guard:wallet-window';
/** The short lock under which it is decided who asks, and the locks of the windows: "…:window <until, epoch ms> <any>". */
const GATE = `${LINE}:gate`, WINDOW = `${LINE}:window `;
/** Two minutes with one window is what a person gets while another request waits (the row that says so has cancel too). */
export const HOLD_MS = 120_000;
/** At most this, and at most half the TTL in use: what waits longer would hardly be worth asking for. */
export const WAIT_MS = 5 * 60_000;
/** A wait shorter than this is not told: a wallet that opens no window (one inside the app) is through by then. */
const TELL_MS = 700;
/** The gate is held for moments. Longer: a page that sleeps has it, and it is done without. */
const GATE_MS = 2_000;

/** What a call tells the line: whether it is waiting for another one now, that its window went to another one, and when it is over (cancelled). */
export interface Turn { waits(on: boolean): void; passed?(): void; over: Promise<unknown> }
export type WalletTurn = <T>(ask: () => Promise<T>, turn: Turn) => Promise<T>;

/** ttlMs: how long this app's transactions are good for (MidnightConfig.ttlSeconds). */
export function walletLine(locks: LockManagerLike | undefined, t: { holdMs?: number; waitMs?: number; tellMs?: number; ttlMs?: number } = {}): WalletTurn {
  const waitMs = t.waitMs ?? Math.min(WAIT_MS, (t.ttlMs ?? Infinity) / 2), holdMs = t.holdMs ?? Math.min(HOLD_MS, waitMs), tellMs = t.tellMs ?? TELL_MS;
  return <T>(ask: () => Promise<T>, turn: Turn): Promise<T> => new Promise<T>((ok, no) => {
    let asked = false, over = false, told = false, since = 0, done!: () => void, lost!: () => void; /** The wallet has answered. */ const answered = new Promise<void>((r) => { done = r; }), /** Its window is another one's. */ passed = new Promise<void>((r) => { lost = r; });
    const timers: ReturnType<typeof setTimeout>[] = []; const later = (ms: number, f: () => void) => { const x = setTimeout(f, Math.min(ms, 2 ** 31 - 1)); timers.push(x); return x; };
    const clear = () => { for (const x of timers.splice(0)) clearTimeout(x); };
    /** f, or ms: whichever is first. hold: a page (a process) that has nothing else to do may end. */
    const within = async (ms: number, hold: boolean, ...f: Promise<unknown>[]) => { let x: ReturnType<typeof setTimeout> | undefined; const long = new Promise<void>((r) => { x = setTimeout(r, Math.min(ms, 2 ** 31 - 1)); }); if (hold) (x as { unref?: () => void } | undefined)?.unref?.(); try { await Promise.race([...f, long]); } finally { clearTimeout(x); } };
    /** The wallet is asked, once. */
    const go = () => {
      if (asked || over) return; asked = true; since = performance.now(); clear();
      if (told) turn.waits(false);
      let p: Promise<T>; try { p = Promise.resolve(ask()); } catch (error) { p = Promise.reject(error); }
      p.then(ok, no).then(done);
    };
    // (asked already: the wallet's answer still has to come back, whenever it comes. It may have booked coins for this transaction: I120)
    const gone = turn.over.then(() => { over = true; clear(); if (!asked) no(new TurnOverError()); }, () => {});
    /** The lock of this window, there when it resolves. Taken from it: another request has asked, and the wallet shows that one. */
    const mark = () => new Promise<void>((there) => {
      let ended = false; void locks!.request(`${WINDOW}${Date.now() + holdMs} ${globalThis.crypto.randomUUID()}`, { mode: 'exclusive' }, async () => { there(); await Promise.race([answered, gone]); ended = true; })
        .catch((e) => { if (!ended && asked && !over && (e as Error | undefined)?.name === 'AbortError') { lost(); turn.passed?.(); } }).finally(there);
    });
    /** Asks when no other window of this site is younger than its time. Where the locks cannot say: at once. */
    const open = async (): Promise<void> => {
      if (!locks?.query) return go();
      while (!asked && !over) {
        const young = await new Promise<string | undefined>((said, fail) => {
          void within(GATE_MS, false, locks.request(GATE, { mode: 'exclusive' }, async () => {
            const all = ((await locks.query!()).held ?? []).map((x) => x.name ?? '').filter((x) => x.startsWith(WINDOW)), other = all.find((x) => timeOf(x) > 0); if (other || asked || over) return said(other);
            await mark(); for (const x of all) void locks.request(x, { mode: 'exclusive', steal: true }, () => {}).catch(() => {});
            go(); said(undefined);
          })).then(() => said(undefined)).catch(fail);
        });
        if (young) await within(timeOf(young), false, gone, locks.request(young, { mode: 'shared' }, () => {}).catch(() => {})); else go(); // (nobody came to the gate in time)
      }
    };
    const timeOf = (x: string) => { const left = Number(x.slice(WINDOW.length).split(' ')[0]) - Date.now(); return left > 0 && left <= HOLD_MS ? left : 0; }; // (more: a clock that was set back)
    /** Holds the line until the wallet answered, the request is over, its window is another one's, or it has had its time. */
    const mine = async () => { if (!over) await open(); if (!over) await within(holdMs - (performance.now() - since), true, answered, gone, passed); };
    void (async () => {
      if (!locks) return go();
      later(tellMs, () => { if (!asked && !over) { told = true; turn.waits(true); } }); later(waitMs, () => { void open().catch(go); });
      if (await locks.request(LINE, { mode: 'exclusive', ifAvailable: true }, async (free) => { if (free) await mine(); return !!free; })) return;
      if (!over) await locks.request(LINE, { mode: 'exclusive' }, mine);
    })().catch(go);
  });
}

/** It ended while it waited for its turn (cancelled, or its time was over): the wallet was not asked, so nothing was sent (I502). */
class TurnOverError extends NotSentError { constructor() { super('call-guard/start: this request ended while it waited for its turn at the wallet; not sent'); this.name = 'TurnOverError'; } }
/** A key change or a deployContract() of the app's own that was cancelled while it waited for its turn. Nothing was sent. */
export class TurnCancelledError extends NotSentError { constructor() { super('call-guard/start: cancelled while it waited for the wallet; not sent'); this.name = 'TurnCancelledError'; } }
/**
 * walletProvider for what goes to the wallet outside a guarded call (a key change, the app's own deployContract() with cg.providers):
 * its balancing stands in the same line. first: before the wallet is asked, in its turn; what it throws ends it (I199). row: what it waits for now ('wallet' after stallMs), with the way to give up; gives back what ends
 * that row. release: gets what the wallet balanced after all, once it was given up (I120). time: from when it was begun (I192). said: what the
 * wallet threw last, itself: midnight-js passes on a copy without its code. stop: gives up what waits now, as cancel does (I202).
 */
export function inLine(wallet: any, turn: WalletTurn, row: (stage: 'turn' | 'passed' | 'wallet', cancel: () => Promise<void>) => () => void, o: { first?: () => Promise<unknown>; time?: () => Promise<Timed>; release?: ((tx: unknown) => unknown) | undefined; stallMs?: number } = {}): { wallet: any; said: () => unknown; stop: () => void } {
  let quit = () => {}; if (typeof wallet?.balanceTx !== 'function') return { wallet, said: () => undefined, stop: () => {} };
  let said: unknown;
  const balanceTx = async (...a: unknown[]) => {
    said = undefined; let stop!: () => void, over = false, gaveUp = false, shown: (() => void) | undefined, slow: ReturnType<typeof setTimeout> | undefined; const stopped = new Promise<void>((r) => { stop = () => { gaveUp = true; r(); }; }); quit = stop;
    const show = (stage?: 'turn' | 'passed' | 'wallet') => { clearTimeout(slow); shown?.(); shown = stage && !over ? row(stage, async () => { stop(); }) : undefined; };
    const ask = async () => { await o.first?.(); if (over) throw new TurnCancelledError(); if (o.stallMs) slow = setTimeout(() => show('wallet'), o.stallMs); return wallet.balanceTx(...a); }; let time: Timed | undefined, answer: Promise<unknown> | undefined;
    const inTurn = (go: () => Promise<unknown>, late?: Promise<unknown>) => turn(go, { waits: (on) => show(on ? 'turn' : undefined), passed: () => show('passed'), over: late ? Promise.race([stopped, late]) : stopped });
    try {
      time = await o.time?.().catch(() => undefined); answer = time ? time.wallet(a[0], ask, inTurn) : inTurn(ask);
      const tx = await Promise.race([answer, stopped.then(() => { throw new TurnCancelledError(); })]); time?.check('hand-over'); return tx;
    } catch (e) { const error = e instanceof TurnOverError && gaveUp ? new TurnCancelledError() : e; /* (the line hears of a cancel before this does) */ void answer?.then((tx) => o.release?.(tx)).catch(() => {}); throw said = error; }
    finally { over = true; show(); }
  };
  // (its other methods run on itself: a class with private fields)
  return { wallet: new Proxy({}, { has: (_, k) => k in wallet, get: (_, k) => (k === 'balanceTx' ? balanceTx : typeof wallet[k] === 'function' ? wallet[k].bind(wallet) : wallet[k]) }), said: () => said, stop: () => quit() };
}

/** The error of the DApp connector (@midnightntwrk/dapp-connector-api 4.x APIError) behind `e`: itself or one of its causes (I251). */
export function connectorError(e: unknown): { code: string; words: string } | undefined {
  const x = (causesOf(e) as ({ type?: unknown; code?: unknown; reason?: unknown; message?: unknown } | null | undefined)[]).find((y) => y?.type === 'DAppConnectorAPIError' && typeof y.code === 'string');
  return x ? { code: x.code as string, words: `${String(x.reason ?? '')} ${String(x.message ?? '')}` } : undefined;
}
/** 'lost': it was restarted and knows this page no more, connecting again helps (I252). 'removed': the person took this site off its list. */
export type WalletSaid = 'no' | 'locked' | 'not-allowed' | 'removed' | 'lost' | 'disconnected' | 'invalid' | 'no-funds' | 'syncing' | 'network';
/**
 * I247, the one place for a wallet's words. Lace puts most of what goes wrong inside it under InternalError or Rejected, and once under InvalidRequest (lace #2243, #2254, #2256,
 * #2274): by its code alone, a wallet without DUST reads "you did not approve it". Tolerant on purpose, the first that fits; a person's own no ("User rejected transaction") fits none.
 * They only choose the sentence: whether something was sent is never read here.
 */
const WORDS: readonly (readonly [WalletSaid, RegExp])[] = [
  ['locked', /\b(un)?lock(ed)?\b/i],
  ['lost', /\bno account (is )?connected\b|\bplease re-?connect\b/i],
  ['no-funds', /insufficient[\s_-]*(funds|dust|night|balance|fees?)|not enough (dust|night|funds|balance|tokens?)|could not balance (dust|the fee)|\bno (spendable )?dust\b/i],
  // the wallet's own DUST proof is made on a state the chain does not have (lace #2254): it has to catch up, the app did nothing wrong
  ['syncing', /not (yet )?(fully )?(synced|synchroni[sz]ed)|still (syncing|synchroni[sz]ing)|\b(is|while) (syncing|synchroni[sz]ing)\b|InvalidDustSpendProof/i],
  ['network', /\b(another|other|wrong|different|unsupported) network\b|network\s*(id\s*)?mismatch/i],
  ['disconnected', /\bwallet( api)? (is |was )?(currently )?(unavailable|not available|gone|closed)|no (active |open )?wallet\b|not connected|disconnected|channel (was )?(closed|shut ?down)|extension context invalidated/i],
];
const wordsOf = (x: { code: string; words: string }): WalletSaid | undefined => WORDS.find(([, r]) => r.test(`${x.code} ${x.words}`))?.[0];
/**
 * I172: what it means, in one word; undefined: neither its code nor its words say: the other rules hold. Lace 2.5.3 answers everything with Rejected while it is locked, and InvalidRequest for a site it does not know (any more): its words
 * tell these from a person's "no" and from a mistake of the app. Words never say whether something was sent: only the step does.
 */
export function walletSaid(e: unknown): WalletSaid | undefined {
  const x = connectorError(e);
  switch (x?.code) {
    case 'Rejected': return wordsOf(x) ?? 'no';
    case 'PermissionRejected': return 'not-allowed';
    case 'Disconnected': return 'disconnected';
    case 'InvalidRequest': return /\bun-?authori[sz]ed\b|\bnot authori[sz]ed\b/i.test(x.words) ? 'removed' : wordsOf(x) ?? 'invalid';
    case 'InsufficientFunds': return 'no-funds';
    default: return x && wordsOf(x);
  }
}
