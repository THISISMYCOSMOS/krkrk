// lab providers proxy: the ONLY place the lab injects anything (CONTRACTS 4.1.1). One proxy per opened device.
// It builds midnight-js-shaped providers over a Backend (fake chain, proof server, wallet, indexer) and the device's
// durable store, and cuts at the scene's injection point:
//
//   point                where                                                         reached when
//   before-prove         proofProvider.proveTx, before the request                       proveTx is entered
//   during-prove         proofProvider.proveTx, request answered, before it returns      the proof came back
//   before-submit        midnightProvider.submitTx entered, before the bytes             submitTx is entered
//   after-submit         the chain accepted the bytes, before submitTx returns           backend.submit returned
//   after-return         the first provider call after submitTx returned                 that call is entered
//   before-store         privateStateProvider.set after a submit, before writing         set is entered
//   before-cleanup       privateStateProvider.set after a submit, right after writing    the write returned
//   indexer-cut          every indexer call after submitTx returned fails (outage)       the first one fails
//   wallet-submit-error  the chain accepted the bytes, then submitTx throws              backend.submit returned
//
// What "cut" means is the runner's (method): 'block' = that call and every later provider call of this device throw
// (the device is cut off; nothing more reaches the chain or the store); 'kill' = the Node process is SIGKILLed;
// 'tab' = the Chromium tab is closed. For indexer-cut and wallet-submit-error, 'block' is the injection itself
// (outage / one throw, the device goes on); 'kill' / 'tab' inject it and then cut.
// probe.reached is set BEFORE the cut runs, so a runner always knows whether the point was reached (R-6: unverified).
// LAB3: the wallet signs with its account (account = the device's scope; scene 19 counts per account); E10
// indexerFetch is the indexer's GraphQL endpoint behind the same indexer cut; reader 'graphql' makes the E3 indexer
// call-guard's own indexerChain (src/chain/indexer.ts) over that endpoint (scene 24).
// No node: imports.
import { indexerChain } from '../../src/chain/indexer.ts';
import type { Backend } from './fake-chain.ts';
import type { IndexerFetch, Kv, LabProviders, Method, Point, PrivateStateLike } from './contract.ts';

export class LabCut extends Error {
  readonly point: string;
  constructor(point: string) { super(`lab: cut at ${point}`); this.point = point; this.name = 'LabCut'; }
}

export interface Probe {
  point?: Point;
  reached: boolean;
  /** Calls per provider member (bypass check: a call() that returned ok with no submit went around the proxy). */
  counts: { prove: number; balance: number; submit: number; get: number; set: number; indexer: number };
  /** set() calls after the device was (re)opened. */
  sets: number;
  outage: boolean;
}

export interface ProxyOptions {
  backend: Backend;
  /** The device's private-state store (the lab's durable store stand-in). */
  kv: Kv;
  method: Method;
  point?: Point;
  /** kill / tab: called once at the point (after probe.reached is set). Must not return normally (process dies, tab closes). */
  onCut?: (point: Point) => Promise<never>;
  coinPublicKey?: string;
  waitMs: number;
  pollMs: number;
  /** The wallet account (the device's scope): stamped on each tx it balances (scene 19 counts per account). */
  account?: string;
  /** 'graphql': E3 = indexerChain over indexerFetch (scene 24). Default: the backend's observe (one consistent answer). */
  reader?: 'graphql';
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function makeProxy(o: ProxyOptions) {
  const probe: Probe = { point: o.point, reached: false, counts: { prove: 0, balance: 0, submit: 0, get: 0, set: 0, indexer: 0 }, sets: 0, outage: false };
  let blocked = false;
  let armedAfterReturn = false;
  let submitted = false;
  let armed = !!o.point; // one-shot: the point fires once per opened device
  const at = (p: Point) => { if (armed && o.point === p) { armed = false; return true; } return false; };

  async function cut(p: Point): Promise<never> {
    probe.reached = true;
    if (o.method === 'block' || !o.onCut) { blocked = true; throw new LabCut(p); }
    return o.onCut(p);
  }
  /** Entry of every provider call. */
  async function enter() {
    if (blocked) throw new LabCut('blocked');
    if (armedAfterReturn) { armedAfterReturn = false; await cut('after-return'); }
  }
  async function indexerCall<T>(f: () => Promise<T>): Promise<T> {
    await enter();
    probe.counts.indexer++;
    if (probe.outage) {
      probe.reached = true;
      if (o.method !== 'block') await cut('indexer-cut');
      throw new Error('indexer: 503 Service Unavailable (lab outage)');
    }
    return f();
  }

  function instrumentStore(p: PrivateStateLike): PrivateStateLike {
    return {
      get: async (id) => { await enter(); probe.counts.get++; return p.get(id); },
      set: async (id, state) => {
        await enter();
        if (submitted && at('before-store')) await cut('before-store');
        await p.set(id, state);
        probe.counts.set++; probe.sets++;
        if (submitted && at('before-cleanup')) await cut('before-cleanup');
      },
      remove: async (id) => { await enter(); return p.remove(id); },
      clear: async () => { await enter(); return p.clear(); },
    };
  }
  const indexerFetch: IndexerFetch = async (_uri, init) => {
    const r = await indexerCall(() => o.backend.graphql(String(init.body)));
    return { ok: true, status: 200, json: async () => r };
  };
  const store: PrivateStateLike = { get: (id) => o.kv.get(id), set: (id, s) => o.kv.set(id, s), remove: (id) => o.kv.delete(id), clear: () => o.kv.clear() };

  const providers: LabProviders = {
    privateStateProvider: instrumentStore(store),
    zkConfigProvider: { get: async (circuitId: string) => { await enter(); return { circuitId }; } },
    proofProvider: {
      async proveTx(tx: any) {
        await enter();
        probe.counts.prove++;
        if (at('before-prove')) await cut('before-prove');
        const proven = await o.backend.prove(tx);
        if (at('during-prove')) await cut('during-prove');
        return proven;
      },
    },
    walletProvider: {
      async balanceTx(tx: any) { await enter(); probe.counts.balance++; return o.backend.balance(tx, o.account); },
      getCoinPublicKey: () => o.coinPublicKey ?? 'lab-coin-public-key',
    },
    midnightProvider: {
      async submitTx(tx: any) {
        await enter();
        probe.counts.submit++;
        if (at('before-submit')) await cut('before-submit');
        const id = await o.backend.submit(tx);
        submitted = true;
        if (at('after-submit')) await cut('after-submit');
        if (at('wallet-submit-error')) {
          probe.reached = true;
          if (o.method !== 'block') await cut('wallet-submit-error');
          throw new Error('wallet: connection lost after sending the transaction (ECONNRESET)');
        }
        if (at('after-return')) armedAfterReturn = true;
        if (at('indexer-cut')) probe.outage = true;
        return id;
      },
    },
    publicDataProvider: {
      async queryTx(txId: string) { return indexerCall(() => o.backend.queryTx(txId)); },
      async watchForTxData(txId: string) {
        // midnight-js waits forever; the lab bounds it by waitMs (a DApp page stuck here is then closed by its user)
        const until = Date.now() + o.waitMs;
        for (;;) {
          const r = await indexerCall(() => o.backend.queryTx(txId));
          if (r) return r;
          if (Date.now() > until) throw new Error(`watchForTxData: ${txId.slice(0, 8)}… not seen within ${o.waitMs} ms`);
          await sleep(o.pollMs);
        }
      },
    },
    indexer: {
      observe: async (ids: string[]) => { const a = await indexerCall(() => o.backend.observe(ids)); return { time: new Date(a.time), found: a.found, network: a.network }; },
      genesis: async () => indexerCall(() => o.backend.genesis()),
    },
    indexerFetch,
  };
  if (o.reader === 'graphql') providers.indexer = indexerChain('http://lab-indexer.invalid/api/v4/graphql', 10_000, indexerFetch);

  return {
    providers,
    probe,
    instrumentStore,
    /** The lab ends an indexer outage (scene 8). */
    endOutage() { probe.outage = false; },
    get blocked() { return blocked; },
  };
}
export type Proxy = ReturnType<typeof makeProxy>;
