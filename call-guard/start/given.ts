// call-guard/start: what an app gives along with a request, beside its arguments (INVARIANTS I230, I231): callTxWith({ requestId, patchState })
// and batch(calls, { requestId, patchState }). The guard does the work (src/core/request.ts, src/patch.ts); this file only looks at the
// options, where a mistake is the developer's and is thrown before any person sees the page.
import type { PatchState } from '../src/browser.ts';
import { asPressed, badRequestId } from '../src/core/request.ts';
import { addressOf } from '../src/core/hash.ts';

/** What one request takes beside its arguments. Keys: hex or the wallet's own (bech32m) form. */
export interface CallTxOptions {
  additionalCoinEncPublicKeyMappings?: ReadonlyMap<string, string>;
  /**
   * Your own name for this request, for a circuit whose arguments are new at every press (a random nonce, the time): with the same requestId the
   * next press is the same request, whatever its arguments are. While the first one can still land nothing else is sent for it, and when it landed
   * and nobody was told, the next press is held once ('already-done'). Not once for ever: that is once(). Text of 1 to 200 characters; it is
   * never written down as it is. Where the first press is sent on, it goes with the arguments of the first press.
   */
  requestId?: string;
  /**
   * What the private state must hold for this request (a witness input, a new secret): (stored) => next, from the state that is stored on this
   * device now, not from a copy of yours. It runs once the earlier requests on this state are settled ('previous-call-open' otherwise, and it does
   * not run), and is in the backup before the request goes. It stays when the request is not sent: run on its own result it must change nothing.
   */
  patchState?: PatchState;
}
const KNOWN = ['additionalCoinEncPublicKeyMappings', 'requestId', 'patchState'];

/** Only what is given, for the guard. Throws for what is wrong. */
export function givenWith(o: CallTxOptions | undefined, where: string, hasState: boolean): CallTxOptions {
  const no = (why: string): never => { throw new Error(`call-guard/start: ${where}: ${why}`); };
  if (o === undefined) return {}; if (typeof o !== 'object' || o === null) no('the options must be an object');
  const odd = Object.keys(o).find((k) => !KNOWN.includes(k)); if (odd !== undefined) no(`there is no option "${odd.slice(0, 40)}" (${KNOWN.join(', ')})`);
  const { additionalCoinEncPublicKeyMappings: keys, requestId, patchState } = o, bad = badRequestId(requestId);
  if (keys !== undefined && !(keys instanceof Map)) no('additionalCoinEncPublicKeyMappings must be a Map');
  if (bad) no(bad);
  if (patchState !== undefined && typeof patchState !== 'function') no('patchState must be a function: (stored) => ({ ...stored, amount })');
  if (patchState !== undefined && !hasState) no('patchState needs a private state, and this contract was joined without a privateStateId');
  return { ...(keys === undefined ? {} : { additionalCoinEncPublicKeyMappings: new Map(keys) }), ...(requestId === undefined ? {} : { requestId }), ...(patchState === undefined ? {} : { patchState }) };
}

/**
 * I342: what the app gives to join(), deploy(), replaceAuthority()... as it is at the press: every one of them waits before it uses it, and an app may wipe a key or
 * go on with its object meanwhile. compiledContract stays the app's (a class of midnight-js), and so do the two providers themselves.
 */
export function specNow<T extends object>(spec: T): T {
  if (typeof spec !== 'object' || spec === null) return spec;
  const out = { ...spec } as Record<string, unknown>;
  for (const k of ['args', 'initialPrivateState', 'signingKey', 'additionalCoinEncPublicKeyMappings', 'once', 'circuitIds', 'outputs']) if (k in out) out[k] = asPressed(out[k]);
  if ('contractAddress' in out) out.contractAddress = addressOf(out.contractAddress); // I730
  if (typeof out.providers === 'object' && out.providers !== null) out.providers = { ...out.providers };
  return out as T;
}
