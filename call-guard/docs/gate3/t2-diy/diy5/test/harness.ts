import { MemoryLevel } from 'memory-level';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { TxFailedError } from '@midnightntwrk/midnight-js-contracts';
import { createDurableCalls } from '../src/index.ts';

export const ADDR = 'ab'.repeat(32);
export const PSID = 'counterPrivateState';
const PASSWORD = 'Str0ng-Pass-Word-1!x';

/** A device = one persistent storage (survives "reloads") */
export function makeStorage(defaultAccount = 'acct-1') {
  const dbs = new Map<string, MemoryLevel<string, any>>();
  return (account = defaultAccount) => levelPrivateStateProvider<string, any>({
    accountId: account, privateStoragePasswordProvider: () => PASSWORD,
    levelFactory: (name: string) => { if (!dbs.has(name)) dbs.set(name, new MemoryLevel<string, any>({ valueEncoding: 'utf8' } as any)); return dbs.get(name) as any; },
  });
}

export class Crash extends Error {}
export class Offline extends Error {}

/** Fake chain + providers. `landed` = tx ids the chain has finalized. */
export function makeChain() {
  const chain = {
    landed: new Map<string, { status: string }>(),
    counter: 0, // public contract state
    clock: 1_000_000,
    offline: false,
    submitted: [] as string[],
    onSubmit: null as null | ((id: string) => void | Promise<void>), // test hook; may throw Crash
    failProve: 0,
    nextStatus: 'SucceedEntirely',
    land(id: string, status = 'SucceedEntirely') { chain.landed.set(id, { status }); if (status === 'SucceedEntirely') chain.counter++; },
  };
  return chain;
}
export type Chain = ReturnType<typeof makeChain>;

let txSeq = 0;
export function makeDevice(chain: Chain, storage: ReturnType<typeof makeStorage>, opts: Record<string, any> = {}) {
  const psp = storage();
  const engine: any = {
    TxFailedError,
    createCallTxOptions: (_c: any, circuitId: string) => ({ circuitId }),
    createUnprovenCallTx: async (providers: any, options: any) => {
      const st = (await providers.privateStateProvider.forContract(ADDR).get(PSID)) ?? { n: -1 };
      return { era: 'v9', calls: [], public: {}, private: { nextPrivateState: { n: st.n + 1 }, unprovenTx: { circuitId: options.circuitId } } };
    },
    submitTxAsync: async (providers: any) => {
      if (chain.failProve > 0) { chain.failProve--; throw new Offline('proof server unreachable'); }
      const id = `tx-${++txSeq}`;
      const tx = { serialize: () => new TextEncoder().encode(id) };
      const txId = await providers.midnightProvider.submitTx(tx);
      return txId;
    },
  };
  const providers: any = {
    privateStateProvider: psp,
    config: { networkId: 'undeployed', ttlSeconds: 600 },
    midnightProvider: {
      supportedEras: ['v9'],
      submitTx: async (tx: any) => {
        const id = new TextDecoder().decode(tx.serialize());
        chain.submitted.push(id);
        if (chain.onSubmit) await chain.onSubmit(id);
        if (chain.offline) throw new Offline('connection cut after send');
        if (chain.nextStatus !== 'pending') chain.land(id, chain.nextStatus);
        return id;
      },
    },
    publicDataProvider: {
      watchForTxData: async (id: string, o?: { maxWaitMs?: number }) => {
        if (chain.offline) throw new Offline('indexer unreachable');
        const r = chain.landed.get(id);
        if (r) return { era: 'v9', txId: id, status: r.status, identifiers: [id] };
        const e: any = new Error('watch timed out'); e.code = 'MIDNIGHT_JS_PR_WATCH_TIMED_OUT'; throw e;
      },
    },
  };
  const durable = createDurableCalls<{ n: number }>({
    providers, compiledContract: {}, contractAddress: ADDR, privateStateId: PSID, engine,
    txIdentifiers: (b) => [new TextDecoder().decode(b)], now: () => chain.clock, retryDelayMs: 1, probeMs: 5, confirmTimeoutMs: 5,
    ...opts,
  });
  return { durable, psp, providers };
}

export async function seed(psp: any, n = 0) { await psp.forContract(ADDR).set(PSID, { n }); }
