// The "DApp" page: real Level private state provider (IndexedDB) + durable-private-state,
// talking to a fake node/indexer over HTTP so the chain outlives page reloads.
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { LedgerTransaction, WatchTimeoutError } from '@midnightntwrk/midnight-js-types';
import { durablePrivateState } from '../../src/index.ts';

const HEADER = 'midnight:transaction[v12](signature[v2],proof,pedersen-schnorr[v1])';
const ADDR = 'ab'.repeat(32);
const enc = new TextEncoder();
const dec = new TextDecoder();
const idOf = (tx: any) => dec.decode(tx.serialize()).slice(HEADER.length + 1);
const api = async (path: string, body?: unknown) => {
  const r = await fetch(path, { method: body === undefined ? 'GET' : 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error);
  return j;
};

const profile = new URL(location.href).searchParams.get('db') ?? 'counter-db';
const psp = levelPrivateStateProvider({
  midnightDbName: profile,
  privateStoragePasswordProvider: () => 'Kp7-qXz!Lw2v-Rt9m',
  accountId: 'browser-account',
});
const providers: any = {
  privateStateProvider: psp,
  config: { networkId: 'undeployed', ttlSeconds: 60 },
  midnightProvider: {
    supportedEras: ['v9'],
    submitTx: async (tx: any) => (await api('/submit', { id: idOf(tx) })).id,
  },
  publicDataProvider: {
    async watchForTxData(id: string, o?: { maxWaitMs?: number }) {
      const end = Date.now() + (o?.maxWaitMs ?? 1e9);
      for (;;) {
        const r = await api(`/tx/${id}`);
        if (r.status) return { era: 'v9', status: r.status, txId: id, identifiers: [id] };
        if (Date.now() >= end) throw new WatchTimeoutError('watchForTxData' as any, id as any, o?.maxWaitMs ?? 1);
        await new Promise((res) => setTimeout(res, 50));
      }
    },
  },
};
let n = 0;
const durable = durablePrivateState<{ privateCounter: number }>({
  providers,
  compiledContract: {},
  contractAddress: ADDR,
  privateStateId: 'counterPrivateState',
  watchTimeoutMs: 2_000,
  recoveryWaitMs: 300,
  deps: {
    async createUnprovenCallTx(p: any, o: any) {
      const s = await p.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId);
      return { private: { nextPrivateState: { privateCounter: s.privateCounter + 1 }, unprovenTx: {} } };
    },
    async submitTxAsync(p: any) {
      const id = `${Date.now().toString(16)}${(++n).toString(16)}${Math.random().toString(16).slice(2)}`.padEnd(64, '0').slice(0, 64);
      return p.midnightProvider.submitTx(LedgerTransaction.fromBytes('v9', 'Finalized', enc.encode(`${HEADER}:${id}`)));
    },
    identifiersOf: (tx: any) => [idOf(tx)],
  },
  onEvent: (e) => console.log(`durable-state: ${e}`),
});

const w = window as any;
w.dapp = {
  seed: () => psp.forContract(ADDR).set('counterPrivateState', { privateCounter: 0 }),
  recover: () => durable.recover().then((r) => r.status),
  state: () => durable.getState(),
  pending: () => durable.pending().then((j) => j?.phase ?? null),
  call: () => durable.call('increment').then((r) => r.status, (e) => `error:${e.name}`),
  exportBackup: (pw: string) => durable.exportBackup(pw),
  importBackup: (b: any, pw: string) => durable.importBackup(b, pw).then((r) => r.status),
};
w.dappReady = true;
