// A file-backed fake chain plus fake contracts/providers, so state survives a killed process.
// The private state provider is the REAL official Level provider (on disk).

import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import type { ContractsModule } from '../src/index.ts';

export const ADDR = '0'.repeat(62) + '01';
export const PSID = 'counterPrivateState';
export const PASSWORD = 'Durable-Test-Pass#9x';

type Tx = { id: string; status: 'SucceedEntirely' | 'FailEntirely' | 'FailFallible'; visibleAt: number; ids: string[] };

export function chain(file: string) {
  const read = (): Tx[] => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []);
  const write = (txs: Tx[]) => { writeFileSync(file + '.tmp', JSON.stringify(txs)); renameSync(file + '.tmp', file); };
  return { read, write, add: (tx: Tx) => write([...read(), tx]) };
}

export interface FakeKnobs {
  /** ms until a submitted tx becomes visible to the indexer */
  inclusionDelayMs?: number;
  status?: Tx['status'];
  /** the node accepts the tx but the answer is lost */
  loseSubmitAnswer?: boolean;
  /** the node never includes the tx */
  drop?: boolean;
  /** indexer calls fail with a network error this many times first */
  indexerFailures?: number;
}

export function fakeWorld(dir: string, knobs: FakeKnobs = {}, dbName = `${dir}/level-db`) {
  const c = chain(`${dir}/chain.json`);
  let seq = 0;
  let indexerFailures = knobs.indexerFailures ?? 0;
  const privateStateProvider = levelPrivateStateProvider<string, any>({
    midnightDbName: dbName,
    accountId: 'a'.repeat(64),
    privateStoragePasswordProvider: () => PASSWORD,
  });
  const txId = () => `tx-${process.pid}-${Date.now()}-${seq++}`;
  const midnightProvider = {
    supportedEras: ['v9'] as any,
    submitTx: async (tx: any) => {
      if (!knobs.drop) c.add({ id: tx.id, ids: [tx.id], status: knobs.status ?? 'SucceedEntirely', visibleAt: Date.now() + (knobs.inclusionDelayMs ?? 0) });
      if (knobs.loseSubmitAnswer) throw new Error('socket hang up');
      return tx.id;
    },
  };
  const publicDataProvider = {
    watchForTxData: async (id: string, opts?: { maxWaitMs?: number }) => {
      if (indexerFailures > 0) { indexerFailures--; throw new Error('ECONNREFUSED indexer'); }
      const until = Date.now() + (opts?.maxWaitMs ?? 1e9);
      for (;;) {
        const tx = c.read().find((t) => t.ids.includes(id) && t.visibleAt <= Date.now());
        if (tx) return { txId: tx.id, identifiers: tx.ids, status: tx.status, era: 'v9', blockHeight: 1 } as any;
        if (Date.now() >= until) throw Object.assign(new Error('watch timed out'), { code: 'MIDNIGHT_JS_PR_WATCH_TIMED_OUT' });
        await new Promise((r) => setTimeout(r, 20));
      }
    },
  };
  const providers = { privateStateProvider, publicDataProvider, midnightProvider, config: { ttlSeconds: 2, networkId: 'undeployed' } } as any;
  // Fake midnight-js-contracts: the witness bumps privateCounter, like the counter's bumpLocalCount.
  const contracts: ContractsModule = {
    createUnprovenCallTx: async (p: any, o: any) => {
      const cur = (await p.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId)) ?? { privateCounter: 0 };
      return { private: { nextPrivateState: { privateCounter: cur.privateCounter + 1 }, unprovenTx: { id: txId() } } };
    },
    submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx),
    TxFailedError: class extends Error {
      code = 'MIDNIGHT_JS_C_TX_FAILED'; record: any; privateState: unknown;
      constructor(_op: string, record: any, d: any) { super(`tx failed: ${record.status}`); this.record = record; this.privateState = d.privateState; }
    } as any,
  };
  const txIdsOf = (tx: any) => [tx.id];
  return { providers, contracts, txIdsOf, chain: c, privateStateProvider };
}
