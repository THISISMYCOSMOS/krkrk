// The testkit's connector adapter with the one thing it leaves out: makeTransfer (it throws 'Not implemented'). Done with the wallet
// SDK's facade in the steps the released Lace 2.5.3 takes (its js/sw/119.js, read on 2026-12-26): transferTransaction with a ttl of
// one hour, signRecipe when something unshielded is in it, finalizeRecipe, and { tx: hex }. Lace sends nothing in there either.
import { DAppConnectorWalletAdapter, MidnightWalletProvider } from '@midnightntwrk/testkit-js';
import { MidnightBech32m, ShieldedAddress, UnshieldedAddress } from '@midnightntwrk/wallet-sdk-address-format';
import pino from 'pino';
import WebSocket from 'ws';

(globalThis as any).WebSocket ??= WebSocket;
const E = process.env;
export const INDEXER = E.INDEXER ?? 'http://127.0.0.1:8088/api/v4/graphql', INDEXER_WS = `${INDEXER.replace(/^http/, 'ws')}/ws`;
export const NODE_URL = E.NODE_URL ?? 'http://127.0.0.1:9944', PROOF = E.PROOF ?? 'http://127.0.0.1:6300';
export const ENV = { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: INDEXER, indexerWS: INDEXER_WS, node: NODE_URL, nodeWS: NODE_URL.replace(/^http/, 'ws'), proofServer: PROOF, faucet: undefined } as any;
export const NIGHT = '0'.repeat(64);
export const LACE_TTL_MS = 3_600_000;

export async function devnetThere() {
  try { await fetch(INDEXER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ block { height } }' }), signal: AbortSignal.timeout(5000) }); }
  catch { console.error(`no devnet: ${INDEXER} does not answer. This script starts none.`); process.exit(2); }
}

const groups = (outputs: any[]) => (['shielded', 'unshielded'] as const).map((kind) => ({ type: kind, outputs: outputs.filter((o) => o.kind === kind).map((o) => ({ type: o.type, amount: o.value, receiverAddress: MidnightBech32m.parse(o.recipient).decode((kind === 'shielded' ? ShieldedAddress : UnshieldedAddress) as any, 'undeployed') })) })).filter((g) => g.outputs.length);

export class Connector extends (DAppConnectorWalletAdapter as any) {
  ttlMs = LACE_TTL_MS;
  w: any;
  constructor(w: any) { super(w, ENV); this.w = w; }
  async makeTransfer(outputs: any[], options?: { payFees?: boolean }): Promise<{ tx: string }> {
    const f = this.w.wallet, recipe = await f.transferTransaction(groups(outputs), { ttl: new Date(Date.now() + this.ttlMs), payFees: options?.payFees ?? true });
    const signed = outputs.some((o) => o.kind === 'unshielded') ? await f.signRecipe(recipe, (payload: any) => this.w.unshieldedKeystore.signDataAsync(payload)) : recipe;
    return { tx: Buffer.from((await f.finalizeRecipe(signed)).serialize()).toString('hex') };
  }
}
export async function wallet(seedNo: string, funded = true): Promise<{ w: any; api: Connector }> {
  const w: any = await MidnightWalletProvider.build(pino({ level: 'error' }) as any, ENV, seedNo.padStart(64, '0')); await w.start(funded);
  return { w, api: new Connector(w) };
}
