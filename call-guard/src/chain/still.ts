// I330: is it still the chain a request was begun on? A devnet that is thrown away and made anew while a proof is made or a wallet window is open takes the coins of the transaction with it: nothing of
// it can land, and the wallet would look for its old chain for two minutes and then say that it is still catching up. So the chain is asked beside the work, every few seconds: the first answer that
// comes from another one ends the request, and the hand-over finds an answer that is there already. Whatever is no answer changes nothing: no indexer, one that has no block 1 yet.
import { NotSentError } from '../core/errors.ts';
import type { ChainIdentity } from './indexer.ts';

/** How often the chain is asked while a request is made. */
export const ASK_MS = 5_000;
/** How long the hand-over waits at most, and only where the last question had no answer. */
export const WAIT_MS = 1_000;

/** I330: the network was made anew, or the indexer is one of another network, while this request was made. Nothing was sent: open the app again (start: setAside() of its StartError). */
export class NetworkChangedError extends NotSentError {
  constructor(was: string, now: string) {
    super(`call-guard: the network was made anew or is another one now (${was}, now ${now}), while this request was made; what it was made from is gone with the chain before; not sent (I330)`);
    this.name = 'NetworkChangedError';
  }
}
const nameOf = (x: ChainIdentity) => `genesis ${String(x.network).slice(0, 12)}${x.origin?.hash ? `, block 1 ${x.origin.hash.slice(0, 12)}` : ''}`;
/** undefined: it cannot be told (an indexer that reads the chain from its start again has no block 1 for a while). */
const same = (was: ChainIdentity, now: ChainIdentity): boolean | undefined => (now.network !== was.network ? false : !was.origin?.hash ? true : now.origin?.hash ? now.origin.hash === was.origin.hash : undefined);

/**
 * was: what the chain said when the request was begun, at `at` (now()). moved: called once, with the error to end the request with. still(): right before the bytes go: throws that error, or
 * goes on; it asks and waits (WAIT_MS at most) only where no answer of the last few seconds is there, or something has just failed that a new chain explains (again). end(): nothing is asked any more.
 */
export function stillThere(ask: () => Promise<ChainIdentity>, was: ChainIdentity, moved: (e: NetworkChangedError) => void, now: () => number = () => performance.now(), at = now()) {
  let known = true, gone: NetworkChangedError | undefined, asked = at, busy = false;
  const look = async (): Promise<void> => {
    const mine = asked = now(); busy = true;
    try {
      const x = await ask(), is = same(was, x); if (is === false && !gone) moved(gone = new NetworkChangedError(nameOf(was), nameOf(x)));
      if (mine >= at) { known = is !== undefined; at = mine; }
    } catch { if (mine >= at) known = false; } finally { if (mine === asked) busy = false; }
  };
  // (a question that never ends does not keep the next one from being asked)
  const timer = setInterval(() => { if (!busy || now() - asked > 2 * ASK_MS) void look(); }, ASK_MS); (timer as { unref?: () => void }).unref?.();
  return {
    async still(again = false): Promise<void> {
      if (!gone && (again || !known || now() - at > 2 * ASK_MS)) { let t: ReturnType<typeof setTimeout> | undefined; await Promise.race([look(), new Promise<void>((r) => { t = setTimeout(r, WAIT_MS); })]); clearTimeout(t); }
      if (gone) throw gone;
    },
    end: () => clearInterval(timer),
  };
}
