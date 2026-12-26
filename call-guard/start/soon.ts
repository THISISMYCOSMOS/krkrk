// call-guard/start: an indexer that takes the connection and then says nothing (I203). midnight-js and an app's own provider wait for it for ever;
// what asks here waits this long, and then it counts as a network that is down: nothing was sent, and the same press can be made again.
export const ANSWER_MS = 20_000;
/** Its message is what codeOfCause() reads as network-down. */
export class NoAnswerError extends Error { constructor(what: string, ms: number) { super(`call-guard/start: no answer from the network in ${ms} ms (${what})`); this.name = 'NoAnswerError'; } }
export function answered<T>(ask: Promise<T>, what: string, ms = ANSWER_MS): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined; void ask.catch(() => {});
  return Promise.race([ask, new Promise<never>((_, no) => { t = setTimeout(() => no(new NoAnswerError(what, ms)), ms); })]).finally(() => clearTimeout(t));
}
