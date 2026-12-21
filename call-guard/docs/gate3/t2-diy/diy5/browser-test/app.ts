import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
class TxFailedError extends Error { constructor(_op: string, public record: any, public details: any) { super('tx failed'); } } // stand-in: the real class needs the ledger wasm bundle
import { createDurableCalls, webLocks } from '../src/index.ts';

const ADDR = 'cd'.repeat(32), PSID = 'counterPrivateState';
// fake chain persisted in localStorage so it survives page reloads, like a real chain would
const chain = {
  landed: (): Record<string, string> => JSON.parse(localStorage.getItem('chain') ?? '{}'),
  land(id: string) { const l = chain.landed(); l[id] = 'SucceedEntirely'; localStorage.setItem('chain', JSON.stringify(l)); },
};
let hang = false;
const psp = levelPrivateStateProvider<string, any>({ accountId: 'browser-acct', privateStoragePasswordProvider: () => 'Br0wser-Pass-Word-1!x' });
const engine: any = {
  TxFailedError,
  createCallTxOptions: (_c: any, circuitId: string) => ({ circuitId }),
  createUnprovenCallTx: async (p: any) => {
    const st = (await p.privateStateProvider.forContract(ADDR).get(PSID)) ?? { n: -1 };
    return { era: 'v9', calls: [], public: {}, private: { nextPrivateState: { n: st.n + 1 }, unprovenTx: {} } };
  },
  submitTxAsync: (p: any) => { const bytes = new TextEncoder().encode('tx-' + crypto.randomUUID()); return p.midnightProvider.submitTx({ serialize: () => bytes }); },
};
const providers: any = {
  privateStateProvider: psp, config: { networkId: 'undeployed', ttlSeconds: 600 },
  midnightProvider: { supportedEras: ['v9'], submitTx: async (tx: any) => { const id = new TextDecoder().decode(tx.serialize()); chain.land(id); if (hang) await new Promise(() => {}); return id; } },
  publicDataProvider: { watchForTxData: async (id: string) => { const s = chain.landed()[id]; if (s) return { era: 'v9', txId: id, status: s, identifiers: [id] }; const e: any = new Error('timeout'); e.code = 'MIDNIGHT_JS_PR_WATCH_TIMED_OUT'; throw e; } },
};
const durable = createDurableCalls<{ n: number }>({
  providers, compiledContract: {}, contractAddress: ADDR, privateStateId: PSID, engine, lock: webLocks,
  txIdentifiers: (b) => [new TextDecoder().decode(b)], probeMs: 50, confirmTimeoutMs: 50,
});
(window as any).dps = {
  seed: async (n: number) => { const v = psp.forContract(ADDR); if ((await v.get(PSID)) == null) await v.set(PSID, { n }); },
  state: () => durable.getState(),
  status: async () => { const s = await durable.status(); return { seq: s.seq, pending: s.pending ? { phase: s.pending.phase, txIds: s.pending.txIds, txId: s.pending.txId } : null, chain: Object.keys(chain.landed()) }; },
  recover: async () => (await durable.recover()).settled.map((x) => x.outcome),
  call: async () => { hang = false; await durable.callTx.increment(); },
  callThatNeverReturns: () => { hang = true; void durable.callTx.increment().catch(() => {}); }, // page is reloaded while this is pending
  chainTxCount: () => Object.keys(chain.landed()).length,
};
document.title = 'ready';
