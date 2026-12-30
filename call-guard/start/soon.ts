// call-guard/start: an indexer that takes the connection and then says nothing (I203). midnight-js and an app's own provider wait for it for ever;
// what asks here waits this long, and then it counts as a network that is down: nothing was sent, and the same press can be made again.
export const ANSWER_MS = 20_000;
/** Its message is what codeOfCause() reads as network-down. */
export class NoAnswerError extends Error { constructor(what: string, ms: number) { super(`call-guard/start: no answer from the network in ${ms} ms (${what})`); this.name = 'NoAnswerError'; } }
export function answered<T>(ask: Promise<T>, what: string, ms = ANSWER_MS): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined, at = performance.now(); void ask.catch(() => {});
  // I327: a limit that is over far too late was not over: the tab stood still (a phone that was put away), and the answer had no time either. It gets some now
  return Promise.race([ask, new Promise<never>((_, no) => { const over = () => { const late = performance.now() - at - ms > 1_000; at = Infinity; if (late) t = setTimeout(over, Math.min(ms, 5_000)); else no(new NoAnswerError(what, ms)); }; t = setTimeout(over, ms); })]).finally(() => clearTimeout(t));
}

/**
 * I206: what says that the person was told is written a moment after the result was given back, when the app has had it on the screen: a page that
 * died in between tells it once more. now(): at once (the session is being stopped, a backup is being made).
 * owes (I722, Node): what is not written yet, until the function it gives is called. held: the answer was that this press was not sent.
 */
export function afterwards(ms: number, owes?: (ids: readonly string[], held: boolean) => () => void) {
  const owed = new Set<() => Promise<void>>();
  let line: Promise<void> = Promise.resolve(); // one after the other: they want the same locks
  const run = (f: () => Promise<void>) => (owed.delete(f) ? line = line.then(f).catch(() => { /* told once more, then */ }) : line);
  return { now: async () => { for (const f of [...owed]) void run(f); await Promise.race([line, new Promise<void>((r) => setTimeout(r, 500))]); /* (a request at work holds the lock) */ }, add(g: ((() => Promise<void>) & { ids?: readonly string[] }) | null | undefined, held = false) { if (!g) return; const over = g.ids && owes?.(g.ids, held), f = over ? () => g().then(over) : g; owed.add(f); setTimeout(() => void run(f), ms); } };
}

/** I346: a handler of the app that is an async function and fails says so by a promise nobody looks at: Node ends the process for that, in the middle of a request. What it throws at once is the caller's, as before. */
export const quietly = <F extends ((...a: any[]) => unknown) | undefined>(f: F, of?: unknown): F => (typeof f !== 'function' ? f : ((...a: unknown[]) => {
  const r = f.apply(of, a); if (typeof (r as { then?: unknown } | null | undefined)?.then === 'function') Promise.resolve(r).catch(() => {}); return r;
}) as F);
