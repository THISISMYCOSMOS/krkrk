// I130: several calls of one contract and one private state in ONE transaction (midnight-js withContractScopedTransaction). For the
// guard it is one call: one journal entry, one candidate state (the last call's), one hand-over. This file only builds it.
// midnight-js builds, proves, submits and stores a scope in one go, and stores the private state only after the chain showed it:
// what call-guard is there to prevent. So the scope runs up to its proof here, the merged unproven transaction is taken there, and
// the guard journals and submits that. Nothing is proved, sent or stored in this file.

/** One call of a batch: the circuit and its arguments. */
export interface BatchCall { circuitId: string; args?: readonly unknown[] }

/** The name a batch has in the journal, in events and beside the wait: its circuits, in order. No circuit's name has a '+'. */
export const batchName = (calls: readonly BatchCall[]) => calls.map((c) => c.circuitId).join('+');
/** The arguments of a batch, for "the same request": every circuit with its own, in order. */
export const batchArgs = (calls: readonly BatchCall[]): unknown[] => calls.map((c) => [c.circuitId, ...(c.args ?? [])]);

/** Throws for a batch that is not one: for the developer. */
export function checkBatch(calls: unknown): asserts calls is readonly BatchCall[] {
  if (!Array.isArray(calls) || calls.length < 2) throw new Error('call-guard: a batch needs at least two calls; use callTx for one');
  for (const c of calls) {
    if (!c || typeof c !== 'object' || typeof c.circuitId !== 'string' || !c.circuitId || c.circuitId.includes('+')) throw new Error('call-guard: every call of a batch is { circuitId, args? }');
    if (c.args !== undefined && !Array.isArray(c.args)) throw new Error(`call-guard: the args of '${c.circuitId}' in a batch must be an array`);
  }
}

/** The batch cannot be sent as one whole, in order: for the developer. Nothing was sent. */
export class BatchError extends Error { constructor(why: string) { super(`call-guard: batch: ${why}; not sent`); this.name = 'BatchError'; } }

export interface BatchSdk {
  withContractScopedTransaction: any; submitCallTx: any;
  /** Transaction of the ledger, and LedgerTransaction of midnight-js-types (null: not there). */
  Transaction: any; LedgerTransaction: any;
}
/** The one intent of a call's own unproven transaction: its segment. */
const segmentOf = (tx: any): number | undefined => { const ids = [...(tx.intents?.keys() ?? [])]; return ids.length === 1 ? ids[0] : undefined; };

/**
 * What createUnprovenCallTx gives, for all calls of the batch at once. result: what each circuit returned, in order.
 * I130, all of it in order or none of it:
 *   - the chain applies the calls by their segment, and midnight-js 6.0.0 draws that at random (midnight-js#1772): the second call
 *     could run first, on a state it was not made for (refused, or worse: landed in another order than the state stored here).
 *     The segments that were drawn are given out again in the order of the calls, before anything is proved.
 *   - a call with a fallible part can fail by itself while the others land. The stored state is the last call's, so a batch with
 *     one is not sent.
 */
export async function createUnprovenBatchTx(sdk: BatchSdk, providers: any, options: any): Promise<any> {
  const { calls, circuitId: _name, args: _args, additionalCoinEncPublicKeyMappings: keys, ...rest } = options as { calls: readonly BatchCall[]; [k: string]: unknown };
  if (typeof sdk.LedgerTransaction?.seal !== 'function') throw new BatchError('@midnightntwrk/midnight-js-types could not be loaded');
  const open = (tx: any) => tx.deserialize({ v9: sdk.Transaction });
  for (let i = 0; i < 5; i++) {
    let merged: { tx: any } | undefined, last: any; const results: unknown[] = [], segments: (number | undefined)[] = [];
    const proofProvider = new Proxy(providers.proofProvider, { get: (p, k) => (k === 'proveTx' ? async (tx: unknown) => { merged = { tx }; throw new Error('call-guard: built'); } : typeof p[k] === 'function' ? p[k].bind(p) : p[k]) });
    try {
      // (no logger: midnight-js would log the stop above as a failed transaction)
      await sdk.withContractScopedTransaction({ ...providers, proofProvider, loggerProvider: undefined }, async (scope: any) => {
        for (const c of calls) {
          last = await sdk.submitCallTx(providers, { ...rest, circuitId: c.circuitId, ...(c.args?.length ? { args: [...c.args] } : {}) }, scope);
          results.push(last.private.result);
          segments.push(segmentOf(open(scope.getLastUnsubmittedCallTxDataToTransact()[0].private.unprovenTx)));
        }
      }, keys === undefined ? {} : { additionalCoinEncPublicKeyMappings: keys });
    } catch (err) { if (!merged) throw err; }
    if (!merged || results.length !== calls.length) throw new BatchError('midnight-js did not hand the transaction over to be proved');
    const tx = open(merged.tx), intents: Map<number, any> = tx.intents ?? new Map();
    if (tx.fallibleOffer?.size || [...intents.values()].some((x) => x.fallibleUnshieldedOffer || x.actions.some((a: any) => a.fallibleTranscript))) throw new BatchError('one of these calls can fail by itself while the others land (it has a fallible part: kernel.checkpoint(), or too much work for the guaranteed part). Call them one at a time');
    if (new Set(segments).size !== calls.length || intents.size !== calls.length || !segments.every((s) => s !== undefined && intents.has(s))) continue; // two calls drew one segment, and midnight-js moved one: which is which cannot be told
    const sorted = (segments as number[]).slice().sort((a, b) => a - b);
    if (sorted.some((s, k) => s !== segments[k])) tx.intents = new Map(sorted.map((s, k) => [s, intents.get(segments[k]!)]));
    return { public: last.public, private: { ...last.private, result: results, unprovenTx: sdk.LedgerTransaction.seal('v9', 'Unproven', tx) } };
  }
  throw new BatchError('the calls could not be put in order');
}
