// call-guard/start: a press waits for what is not ours (the app's own functions, the files of the contract, the wallet, the prover, the network), and none of them has
// to answer. From its hand-over to the wallet a request has a row of its own, which says so and can stop it (I54). This is the same from the press on: whatever a
// press waits for before that, after stallMs there is a row in onChange, and its cancel() ends the press at once, with nothing sent (INVARIANTS I343).
import { CallCancelledError } from '../src/browser.ts';
import type { PressWaits } from '../src/told.ts';
import type { Recovery } from './index.ts';

/**
 * I855: one press, by the entry it has in a journal. Not by the id alone: a payment, and a deployment that was refused, keep theirs when they are pressed again, and what
 * was said of one press (that it was stopped) is not true of the next one. Each press makes its entry anew, so with a time of its own.
 */
export const pressIn = (e: { id: string; createdAt: string }): string => `${e.id} ${e.createdAt}`;

export interface Waits extends PressWaits {
  /** Ends with CallCancelledError as soon as the press is stopped. What the other side still does after that is not listened to. */
  or<T>(p: T | Promise<T>): Promise<T>;
  /** It waits for something of the app once more (steps()). */
  again(): void;
  end(): void;
}
export function createWaits(d: { stallMs: number; show: (row: Recovery) => () => void; row: (key: string, circuitId: string | undefined, cancel: () => Promise<void>) => Recovery }) {
  return (key: string, circuitId?: string): Waits => {
    let began = performance.now(), over = false, stopped = false, hide = () => {}, t: ReturnType<typeof setTimeout> | undefined, fail!: (e: unknown) => void;
    const cancelled = new Promise<never>((_, no) => { fail = no; }); cancelled.catch(() => {});
    const error = () => new CallCancelledError({ id: '', key, circuitId: circuitId ?? '' });
    const quiet = () => { clearTimeout(t); hide(); hide = () => {}; }, wait = () => { if (d.stallMs > 0) t = setTimeout(() => { hide = d.show(d.row(key, circuitId, async () => { if (over) return; stopped = over = true; quiet(); fail(error()); })); }, d.stallMs); (t as { unref?: () => void } | undefined)?.unref?.(); };
    wait();
    return {
      or: (p) => Promise.race([Promise.resolve(p), cancelled]),
      take() { if (stopped) throw error(); over = true; quiet(); return performance.now() - began; },
      again() { if (stopped) throw error(); quiet(); over = false; began = performance.now(); wait(); },
      end() { over = true; quiet(); },
    };
  };
}
