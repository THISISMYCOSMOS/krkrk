// Mocks of the midnight-js providers and of the two official contracts functions.
// They keep the shapes the library relies on, nothing more.

export const ADDR = 'aa'.repeat(32);
export const PSID = 'counterPrivateState';
export type PS = { privateCounter: number };

export function memoryPrivateStateProvider(store = new Map<string, unknown>()) {
  const k = (a: string, id: string) => `${a.toLowerCase()}/${id}`;
  return {
    store,
    forContract(addr: string) {
      return {
        contractAddress: addr.toLowerCase(),
        get: async (id: string) => (store.has(k(addr, id)) ? structuredClone(store.get(k(addr, id))) : null),
        set: async (id: string, v: unknown) => void store.set(k(addr, id), structuredClone(v)),
        remove: async (id: string) => void store.delete(k(addr, id)),
        clear: async () => undefined,
        exportPrivateStates: async ({ password }: { password: string }) => ({
          password,
          states: [...store].filter(([key]) => key.startsWith(addr.toLowerCase() + '/')).map(([key, v]) => [key.split('/')[1], structuredClone(v)]),
        }),
        importPrivateStates: async (data: any, { password }: { password: string }) => {
          if (data.password !== password) throw new Error('ExportDecryptionError');
          for (const [id, v] of data.states) store.set(k(addr, id), structuredClone(v));
          return { imported: data.states.length, skipped: 0, overwritten: 0 };
        },
      };
    },
  };
}

/** A chain with a mempool: txs accepted by the node are included when the test says so. */
export class FakeChain {
  mempool = new Map<string, { status: string }>();
  included = new Map<string, any>();
  height = 0;
  networkDown = false;
  include(txId: string, status = 'SucceedEntirely') {
    if (!this.mempool.has(txId)) throw new Error(`unknown tx ${txId}`);
    this.included.set(txId, { txId, identifiers: [txId], status, blockHeight: ++this.height });
    this.mempool.delete(txId);
  }
  publicDataProvider() {
    return {
      watchForTxData: async (txId: string, o?: { maxWaitMs?: number }) => {
        const until = Date.now() + (o?.maxWaitMs ?? 1e9);
        for (;;) {
          if (this.networkDown) throw new Error('fetch failed: ECONNRESET');
          const r = this.included.get(txId);
          if (r) return r;
          if (Date.now() >= until) throw Object.assign(new Error('watch timed out'), { code: 'MIDNIGHT_JS_PR_WATCH_TIMED_OUT' });
          await new Promise((res) => setTimeout(res, 5));
        }
      },
    };
  }
  midnightProvider() {
    return {
      supportedEras: ['v9'],
      submitTx: async (tx: { id: string }) => {
        if (this.networkDown) throw new Error('fetch failed: ECONNRESET');
        this.mempool.set(tx.id, { status: 'pending' });
        return tx.id;
      },
    };
  }
}

let txSeq = 0;
/** Mock of createUnprovenCallTx / submitTx with hooks to fail or hang at chosen points. */
export function fakeDeps(hooks: { failProve?: () => boolean; afterSend?: (txId: string) => Promise<void> | void } = {}) {
  return {
    createUnprovenCallTx: async (providers: any, o: any) => {
      const cur = (await providers.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId)) as PS | null;
      if (cur === null) throw new Error('PrivateStateNotFoundError');
      return { private: { nextPrivateState: { privateCounter: cur.privateCounter + 1 }, unprovenTx: { circuitId: o.circuitId } } };
    },
    submitTx: async (providers: any, o: any) => {
      if (hooks.failProve?.()) throw new Error('ProofServerError: proof server unavailable');
      const txId = await providers.midnightProvider.submitTx({ id: `tx${++txSeq}` });
      await hooks.afterSend?.(txId);
      return providers.publicDataProvider.watchForTxData(txId);
    },
  };
}

export const identifiersOf = (tx: { id: string }) => [tx.id];
export const never = () => new Promise<never>(() => undefined);
/** A fresh lock per "page", the way a reload starts a new JS realm. */
export const pageLock = () => {
  let q: Promise<unknown> = Promise.resolve();
  return <T>(_n: string, fn: () => Promise<T>) => {
    const r = q.then(fn, fn);
    q = r.catch(() => undefined);
    return r;
  };
};
