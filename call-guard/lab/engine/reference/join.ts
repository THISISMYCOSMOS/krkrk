// E13 (opt-in scene 28, N1): the join of the official examples, shared by the subjects that attach the way a plain
// midnight-js 6.0.0 DApp does (FINDINGS 2026-12-22 H1 example-bboard `api/src/index.ts:237-238`, H3, H4):
//   const existing = await privateStateProvider.get(id);
//   await findDeployedContract(providers, { contractAddress, privateStateId: id, initialPrivateState: existing ?? fresh() });
// findDeployedContract stores initialPrivateState as is (6.0.0 dist/index.js 5253), and without it a device with nothing
// stored gets PrivateStateNotFoundError (5258): so the examples pass `existing ?? fresh()`, and a device with nothing
// stored silently starts with a new secret. `create` (a person's "new participant") is ignored: this app never asks.
// No node: imports.
import type { LabSdk, PrivateStateLike } from '../contract.ts';

const rnd = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));
const hexOf = (u: Uint8Array) => Array.from(u, (b) => b.toString(16).padStart(2, '0')).join('');

/** A new participant's private state: a new random secret (the lab contract's count starts at 0). */
export const newSecretState = () => ({ count: 0n, secret: `participant-${hexOf(rnd(16))}`, sk: rnd(32) });

export async function officialJoin(sdk: LabSdk, providers: any, view: PrivateStateLike, contractAddress: string, privateStateId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    if (!sdk.findDeployedContract) throw new Error('lab: this SDK has no findDeployedContract');
    const existing = await view.get(privateStateId);
    await sdk.findDeployedContract(providers, { contractAddress, privateStateId, initialPrivateState: existing ?? newSecretState() });
    return { ok: true };
  } catch (e: any) { return { ok: false, error: `${e?.name ?? 'Error'}: ${String(e?.message ?? e).slice(0, 120)}` }; }
}
