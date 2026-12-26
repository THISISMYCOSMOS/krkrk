// I231: patchState, what the app puts into the private state right before a call is built on it (a witness input, a secret of this request).
// An app that does it with a write of its own writes from a copy it holds, or while an earlier call is still open: then the one that lands
// later belongs to a state that is no longer there. So the guard runs it: on the value that is stored, under the lock of that private state,
// after the earlier calls of it are settled, and before the state is read for the proof. Pure: no I/O here (createGuardCore does the write).
//   - It stays when the call is not sent after all (one the wallet refused can still land, and it was built on this value), so the next press
//     finds it there: run on its own result it must change nothing. That is tried at every press, not only asked for in the documents.
//   - It gets a copy, and what it gives is copied: nothing the app holds aliases what is stored.
import { assertJournalable, decode, encode } from './core/codec.ts';
import { NotSentError } from './core/errors.ts';
import { stateHash } from './core/hash.ts';

/** Gives the private state to go on with, made from the stored one. May be async. Must not call the contract or write this private state itself. */
export type PatchState = (stored: any) => unknown;

/** What patchState gave cannot be used: for the developer. Nothing was sent and nothing was stored. Its message never has a value in it; what the app's function threw is `cause`. */
export class PatchStateError extends NotSentError {
  constructor(why: string, options?: { cause?: unknown }) { super(`call-guard: patchState ${why}; not sent`, options); this.name = 'PatchStateError'; }
}

/** The value to store. Throws PatchStateError, or JournalValueError for a value that cannot be kept (I26). */
export async function patchOf(patch: PatchState, stored: unknown): Promise<unknown> {
  const run = async (x: unknown): Promise<unknown> => {
    let r: unknown;
    try { r = await patch(decode(encode(x))); }
    catch (cause) { throw new PatchStateError(`threw ${String((cause as Error | undefined)?.name ?? typeof cause).slice(0, 40)}`, { cause }); }
    if (r === null || r === undefined) throw new PatchStateError('gave nothing back: return the whole private state, e.g. (s) => ({ ...s, amount })');
    assertJournalable(r, 'patchState()'); return decode(encode(r));
  };
  const next = await run(stored);
  if (stateHash(await run(next)) !== stateHash(next)) throw new PatchStateError('gives something else when it is run on its own result, and it can run more than once for one request: draw a new secret or count outside of it, or keep the one that is there: (s) => ({ ...s, secret: s.secret ?? newSecret })');
  return next;
}
