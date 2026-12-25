// Coin nullifiers of a finalized ledger tx (side check). Pure.
// biome-ignore lint: ledger Transaction is untyped here on purpose (any ledger copy works)
export function nullifiersOf(tx: any): { zswap: string[]; dust: string[] } {
  const offers = [tx.guaranteedOffer, ...[...(tx.fallibleOffer?.values?.() ?? [])]].filter(Boolean);
  const zswap = offers.flatMap((o: any) => o.inputs ?? []).map((i: any) => String(i.nullifier));
  const dust = [...(tx.intents?.values?.() ?? [])].flatMap((i: any) => i.dustActions?.spends?.map((s: any) => s.oldNullifier.toString(16)) ?? []);
  return { zswap, dust };
}


/**
 * I150: the segments the contract calls of a finalized tx are in, when nothing of any of them is in the guaranteed part (a circuit
 * without kernel.checkpoint() that is too heavy for it). The ledger applies a segment's fallible part whole or not at all, so if the
 * chain says that these segments failed, no effect of the calls is on chain. undefined: part of a call may stay, or not known.
 */
export function fallibleOnly(tx: any): number[] | undefined {
  try {
    const own = [...(tx.intents?.entries?.() ?? [])].filter(([, x]: any) => x.actions?.length) as [number, any][];
    const all = own.flatMap(([, x]) => x.actions);
    return all.length && own.every(([id]) => Number.isSafeInteger(id) && id > 0) && all.every((a: any) => a.fallibleTranscript && a.guaranteedTranscript === undefined && 'guaranteedTranscript' in a) ? own.map(([id]) => id) : undefined;
  } catch { return undefined; }
}
