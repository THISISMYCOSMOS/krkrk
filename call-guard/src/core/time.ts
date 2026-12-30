/**
 * I192: how long a transaction has until its TTL, counted from when its building began (midnight-js sets the TTL then, by this device's clock).
 * Reckoned by what has passed since, on both clocks: the monotonic one stands still while some devices sleep, and the other can be set.
 */
import { NotSentError } from './errors.ts';

export interface Began { mono: number; wall: number }
/**
 * ttl: epoch ms, as Sdk.inspect gives it. set: the TTL the app has set, in ms, for one that was over before its building began by this device's
 * clock: another clock made it. undefined: it cannot be told, and nothing is held back for it.
 */
export function lifeOf(ttl: unknown, began: Began, set?: number): number | undefined {
  if (typeof ttl !== 'number' || !Number.isFinite(ttl)) return undefined;
  const own = ttl - began.wall; return own > 0 ? own : set;
}
export const leftOf = (life: number, began: Began, now: Began): number => life - Math.max(now.mono - began.mono, now.wall - began.wall);
/**
 * What must be left of a TTL: before the wallet is asked, a minute for the person to look at it and approve (of a short TTL a fifth); before the
 * bytes go, a sixth of that: a block takes 6 s.
 */
export const needOf = (ttlMs: number, before: 'wallet' | 'hand-over'): number => { const x = Math.min(60_000, ttlMs / 5); return before === 'wallet' ? x : x / 6; };

/** I192: its proof, the wallet or the line at the wallet took so long that the transaction would (nearly) be past its TTL. Nothing was sent: the next press makes a new one. */
export class TooLateError extends NotSentError {
  constructor(left: number, before: 'wallet' | 'hand-over') {
    super(`call-guard: this transaction has ${left > 0 ? `only ${Math.round(left / 1000)} s left until its TTL` : 'passed its TTL'} (the proof, the wallet or another request at the wallet took that long); ${before === 'wallet' ? 'the wallet was not asked for it and ' : ''}nothing was sent (I192)`);
    this.name = 'TooLateError';
  }
}

/**
 * I365: midnight-js sets the TTL by this device's clock, and that is so far behind the chain's that the transaction would be past its TTL, or nearly. Pressing again
 * does not help: the clock has to be set. Nothing was sent. behindMs: at least so much.
 */
export class ClockBehindError extends TooLateError {
  readonly behindMs: number;
  constructor(behindMs: number, left: number, before: 'wallet' | 'hand-over') {
    super(left, before); this.name = 'ClockBehindError'; this.behindMs = behindMs;
    this.message = `call-guard: the clock of this device is ${Math.round(behindMs / 60_000)} minutes or more behind the chain, and the TTL of a transaction is set by it: it would be over, or nearly; nothing was sent. Set the clock (I365)`;
  }
}
/** How far this device's clock is behind the chain at the least (ms). time: of a block that is there, wall: this clock after it was read. Below a minute: nothing (a block may be made a few seconds ahead). */
export const behindOf = (time: Date | undefined, wall: number): number => { const x = (time?.getTime() ?? NaN) - wall; return x >= 60_000 ? x : 0; };

/**
 * I505: the chain's time now, for what is compared with the time of a block (when a call was refused, when a ledger was read). This device's clock alone is no measure: where
 * it is slow, a head from before the refusal reads as one from after it. The newest head that this page has seen, and what has passed since on the monotonic clock,
 * is a time the chain has reached for sure; where the device's own clock is later than that, it counts. For all that read through the same reader (the guards of one page).
 * What it cannot know: an indexer that was behind from this page's first answer on AND a slow clock, both at once, look like neither.
 */
/** How old a head is, about, when an indexer shows it: its block has to be final first. What is reckoned from a head only is that much too early. */
const FINAL_MS = 12_000;
const HEADS = new WeakMap<object, { time: number; mono: number }>();
export function chainTimeOf(reader: object, clock: { mono(): number; wall(): number }) {
  const reached = (): number => { const h = HEADS.get(reader); return h ? h.time + clock.mono() - h.mono : -Infinity; };
  return {
    saw(head: Date | undefined): void { const time = head instanceof Date ? head.getTime() : NaN; if (time > reached()) HEADS.set(reader, { time, mono: clock.mono() }); },
    /** For when something happened (a refusal, a read of the ledger), to be compared with heads that come later: rather too late than too early (I515: there is no other "now" to compare with). */
    at: (): string => new Date(Math.max(clock.wall(), reached() + FINAL_MS)).toISOString(),
  };
}

export type Timed = ReturnType<typeof timed>;
/**
 * The time of one transaction from `began` on (now). inspect: Sdk.inspect. One whose TTL cannot be read before the wallet has it is not held to
 * it (start/transfer.ts: the wallet itself makes that transaction, and the same bytes may have been handed over before). ttlSeconds:
 * MidnightConfig.ttlSeconds. late: it was begun before this (nobody knows when), so one that is past its TTL now is past it. behind: behindOf().
 */
export function timed(clock: { mono(): number; wall(): number }, inspect: (tx: any) => { ttl?: number }, ttlSeconds: unknown, late = false, behind = 0) {
  const now = (): Began => ({ mono: clock.mono(), wall: clock.wall() }), began = now(), set = Number(ttlSeconds) > 0 ? Number(ttlSeconds) * 1000 : undefined; let life: number | undefined;
  const need = (before: 'wallet' | 'hand-over') => needOf(set ?? life!, before), left = () => leftOf(life!, began, now()), check = (before: 'wallet' | 'hand-over') => { if (life !== undefined && left() < need(before)) throw over(before); };
  const over = (before: 'wallet' | 'hand-over') => (behind && left() + behind >= need(before) ? new ClockBehindError(behind, left(), before) : new TooLateError(left(), before)), lives = (ttl: unknown) => { const own = lifeOf(ttl, began); return own === undefined ? lifeOf(ttl, began, late ? 0 : set) : own - behind; };
  return {
    check,
    /** Before anything is built or proved: midnight-js would give it the TTL that was set, from now on by this clock. */
    start() { if (behind && set !== undefined && set - behind < need('wallet')) throw new ClockBehindError(behind, set - behind, 'wallet'); },
    /** The one the wallet gave back: its TTL may be shorter. */
    final(ttl: unknown) { const own = life === undefined ? undefined : lives(ttl); if (own !== undefined) life = Math.min(life!, own); },
    /** ask() asks the wallet about tx, unless too little is left. turn: in its turn (GuardOptions.walletTurn); one whose time runs out while it waits ends then, not when its turn comes, and leaves the line (over). */
    async wallet<T>(tx: unknown, ask: () => Promise<T>, turn?: (go: () => Promise<T>, over: Promise<unknown>) => Promise<T>): Promise<T> {
      try { life = lives(inspect(tx).ttl); } catch { life = undefined; }
      let asked = false, timer: ReturnType<typeof setTimeout> | undefined; const go = async () => { check('wallet'); asked = true; return ask(); }; if (!turn) return go();
      const end = new Promise<never>((_, no) => { if (life !== undefined) timer = setTimeout(() => { if (!asked) no(over('wallet')); }, Math.min(Math.max(0, left() - need('wallet')), 2 ** 31 - 1)); });
      const ended = end.catch(() => {}); try { return await Promise.race([turn(go, ended), end]); } finally { clearTimeout(timer); }
    },
  };
}
