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
// LAB4 (docs/gate3/BENCH.md): the bench cut (`bench`), one per opened device, by call stage and cut kind:
//   point            where it fires                                                    stage
//   call-start       the first provider call after the host began the call (beginCall)  1 before proving
//   before-prove     proveTx entered, before the request                                 1
//   during-prove     the proof came back, before proveTx returns                         2 proving
//   wallet-entry     walletProvider.balanceTx entered (the wallet holds the tx)          3 wallet .. submit returns
//   before-submit    submitTx entered, before the bytes                                  3
//   after-submit     the chain accepted the bytes, before submitTx returns               3
//   in-block-wait    after submitTx returned: the first provider call at chain time >= accepted + offsetMs, or the
//                    indexer answer that would show the block, whichever comes first     4 submit returned .. block
//   after-seen       the first provider call after an indexer answer showed the block    5 block .. stored
//   before-store     privateStateProvider.set after a submit, before writing             5
//   before-cleanup   privateStateProvider.set after a submit, right after writing        6 right after the store
//   (after-call: the call returned ok; the bench script does it, not the proxy)          6
// Kinds: refresh / tab-close / browser-exit / kill = the device dies there (as `cut`: block = every later provider
// call throws, kill = SIGKILL, tab = the tab closes); offline = from there every remote call (proof server, wallet,
// node, indexer, zk config) is refused, the answer in flight is lost; indexer-stop = the same for the indexer only;
// both end after `outageCalls` refused calls (one per second of the bench's clock) or when the lab ends them;
// wallet-reject = the wallet refuses (DApp connector APIError 'Rejected') at balanceTx or submitTx, nothing sent.
// The device goes on running for the last three. probe.bench says whether and when it fired.
// No node: imports.
import { indexerChain } from '../../src/chain/indexer.ts';
import type { Backend } from './fake-chain.ts';
import type { IndexerFetch, Kv, LabProviders, Method, Point, PrivateStateLike } from './contract.ts';

export class LabCut extends Error {
  readonly point: string;
  constructor(point: string) { super(`lab: cut at ${point}`); this.point = point; this.name = 'LabCut'; }
}

export type BenchPoint = 'call-start' | 'before-prove' | 'during-prove' | 'wallet-entry' | 'before-submit' | 'after-submit' | 'in-block-wait' | 'after-seen' | 'before-store' | 'before-cleanup' | 'after-call';
export type BenchKind = 'refresh' | 'tab-close' | 'browser-exit' | 'kill' | 'offline' | 'indexer-stop' | 'wallet-reject';
export const DEAD_KINDS: readonly BenchKind[] = ['refresh', 'tab-close', 'browser-exit', 'kill'];
export interface BenchCut { point: BenchPoint; kind: BenchKind; /** in-block-wait: chain ms after the bytes were accepted */ offsetMs?: number; /** offline / indexer-stop: refused calls before the outage ends (default 30) */ outageCalls?: number }
export interface BenchProbe {
  point: BenchPoint; kind: BenchKind; fired: boolean;
  /** chain time when it fired, and (stages 4–6) ms after the cut call's bytes were accepted */
  atChainMs?: number; sinceAcceptMs?: number; acceptedAt?: number;
  /** remote calls refused by the outage; whether it ended by itself (outageCalls reached) */
  refused: number; outageOver: boolean;
  /** an indexer answer showed the cut call's block */
  seenBlock: boolean;
}
/** The DApp connector's APIError for "the user rejected the request" (@midnightntwrk/dapp-connector-api 4.x ErrorCodes). */
export class LabWalletRejected extends Error {
  readonly code = 'Rejected'; readonly type = 'DAppConnectorAPIError'; readonly reason: string;
  constructor(where: string) { super(`lab wallet: the user rejected the request (${where})`); this.name = 'APIError'; this.reason = this.message; }
}

export interface Probe {
  point?: Point;
  bench?: BenchProbe;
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
  /** LAB4 bench cut (see the header). */
  bench?: BenchCut;
  /** LAB4: the lab's tag of this device, stamped on each tx its wallet balances (counting only). */
  device?: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function makeProxy(o: ProxyOptions) {
  const probe: Probe = { point: o.point, reached: false, counts: { prove: 0, balance: 0, submit: 0, get: 0, set: 0, indexer: 0 }, sets: 0, outage: false };
  let blocked = false;
  let armedAfterReturn = false;
  let submitted = false;
  let armed = !!o.point; // one-shot: the point fires once per opened device
  const at = (p: Point) => { if (armed && o.point === p) { armed = false; return true; } return false; };

  // ---- LAB4 bench cut ----
  const B = o.bench;
  if (B) probe.bench = { point: B.point, kind: B.kind, fired: false, refused: 0, outageOver: false, seenBlock: false };
  const bp = probe.bench;
  let bArmed = !!B && B.point !== 'after-call';
  let callBegun = false, returned = false, acceptedAt: number | undefined, fireNext = false;
  let down: 'all' | 'indexer' | null = null;
  const submittedIds = new Set<string>();
  const dead = !!B && DEAD_KINDS.includes(B.kind);
  const here = (p: BenchPoint) => bArmed && B!.point === p;
  /** The bench trigger fired at a point. Dead kinds cut there (never return); the others start their effect. */
  async function fire(p: BenchPoint, lateAnswer = false): Promise<void> {
    bArmed = false;
    bp!.fired = true; probe.reached = true;
    try { const t = await o.backend.now(); bp!.atChainMs = t; if (acceptedAt !== undefined) { bp!.acceptedAt = acceptedAt; bp!.sinceAcceptMs = t - acceptedAt; } } catch { /* the clock is the lab's: never fails in-process */ }
    if (dead) return cut(p as unknown as Point);
    if (B!.kind === 'offline') down = 'all';
    else if (B!.kind === 'indexer-stop') down = 'indexer';
    else if (B!.kind === 'wallet-reject') throw new LabWalletRejected(p);
    // an answer that was on its way when the network went: lost (the device sees an error, not the answer)
    if (lateAnswer && (B!.kind === 'offline' || (B!.kind === 'indexer-stop' && p !== 'during-prove' && p !== 'after-submit'))) throw refusal(B!.kind === 'offline' ? 'remote' : 'indexer');
  }
  const refusal = (what: 'remote' | 'indexer') => new Error(what === 'indexer' ? 'indexer: 503 Service Unavailable (lab: indexer stopped)' : 'fetch failed: ENETUNREACH (lab: device offline)');
  /** A remote call while an outage is on: refused (one second of the bench's clock each); the outage ends after outageCalls. */
  function gate(kind: 'indexer' | 'remote') {
    if (!down || (down === 'indexer' && kind !== 'indexer')) return;
    bp!.refused++;
    if (bp!.refused >= (B!.outageCalls ?? 30)) { down = null; bp!.outageOver = true; }
    throw refusal(down === 'indexer' || kind === 'indexer' ? 'indexer' : 'remote');
  }
  /** Bench checks at the entry of every provider call. */
  async function benchEnter() {
    if (!bArmed) return;
    if (here('call-start') && callBegun) return fire('call-start');
    if (fireNext && (here('after-seen'))) return fire('after-seen');
    if (here('in-block-wait') && returned && !bp!.seenBlock && acceptedAt !== undefined) {
      if ((await o.backend.now()) >= acceptedAt + (B!.offsetMs ?? 0)) return fire('in-block-wait');
    }
  }
  /** An indexer answer: does it show the cut call's block? */
  function showsBlock(ids: string[], r: unknown): boolean {
    if (!submittedIds.size || !ids.some((x) => submittedIds.has(String(x).replace(/^0x/, '')))) return false;
    if (r === null || r === undefined) return false;
    if (typeof r === 'object' && 'found' in (r as any)) return !!(r as any).found;
    if (typeof r === 'object' && 'data' in (r as any)) return /"transactionResult"/.test(JSON.stringify((r as any).data ?? null));
    return true;
  }
  async function afterIndexer<T>(ids: string[], r: T): Promise<T> {
    if (!B || !submittedIds.size || !showsBlock(ids, r)) return r;
    if (!bp!.seenBlock && bArmed && B.point === 'in-block-wait' && returned) { bp!.seenBlock = true; await fire('in-block-wait', true); }
    bp!.seenBlock = true;
    if (bArmed && B.point === 'after-seen') fireNext = true;
    return r;
  }

  async function cut(p: Point): Promise<never> {
    probe.reached = true;
    if (o.method === 'block' || !o.onCut) { blocked = true; throw new LabCut(p); }
    return o.onCut(p);
  }
  /** Entry of every provider call. */
  async function enter() {
    if (blocked) throw new LabCut('blocked');
    if (armedAfterReturn) { armedAfterReturn = false; await cut('after-return'); }
    await benchEnter();
  }
  async function indexerCall<T>(f: () => Promise<T>, ids: string[] = []): Promise<T> {
    await enter();
    probe.counts.indexer++;
    if (probe.outage) {
      probe.reached = true;
      if (o.method !== 'block') await cut('indexer-cut');
      throw new Error('indexer: 503 Service Unavailable (lab outage)');
    }
    gate('indexer');
    return afterIndexer(ids, await f());
  }

  function instrumentStore(p: PrivateStateLike): PrivateStateLike {
    return {
      get: async (id) => { await enter(); probe.counts.get++; return p.get(id); },
      set: async (id, state) => {
        await enter();
        if (submitted && at('before-store')) await cut('before-store');
        if (submitted && here('before-store')) await fire('before-store');
        await p.set(id, state);
        probe.counts.set++; probe.sets++;
        if (submitted && at('before-cleanup')) await cut('before-cleanup');
        if (submitted && here('before-cleanup')) await fire('before-cleanup');
      },
      remove: async (id) => { await enter(); return p.remove(id); },
      clear: async () => { await enter(); return p.clear(); },
    };
  }
  const indexerFetch: IndexerFetch = async (_uri, init) => {
    const body = String(init.body);
    const r = await indexerCall(() => o.backend.graphql(body), [...submittedIds].filter((x) => body.includes(x)));
    return { ok: true, status: 200, json: async () => r };
  };
  const store: PrivateStateLike = { get: (id) => o.kv.get(id), set: (id, s) => o.kv.set(id, s), remove: (id) => o.kv.delete(id), clear: () => o.kv.clear() };

  const providers: LabProviders = {
    privateStateProvider: instrumentStore(store),
    zkConfigProvider: { get: async (circuitId: string) => { await enter(); gate('remote'); return { circuitId }; } },
    proofProvider: {
      async proveTx(tx: any) {
        await enter();
        probe.counts.prove++;
        if (at('before-prove')) await cut('before-prove');
        if (here('before-prove')) await fire('before-prove');
        gate('remote');
        const proven = await o.backend.prove(tx);
        if (at('during-prove')) await cut('during-prove');
        if (here('during-prove')) await fire('during-prove', true);
        return proven;
      },
    },
    walletProvider: {
      async balanceTx(tx: any) {
        await enter(); probe.counts.balance++;
        if (here('wallet-entry')) await fire('wallet-entry');
        gate('remote');
        return o.backend.balance(tx, o.account, o.device);
      },
      getCoinPublicKey: () => o.coinPublicKey ?? 'lab-coin-public-key',
    },
    midnightProvider: {
      async submitTx(tx: any) {
        await enter();
        probe.counts.submit++;
        if (at('before-submit')) await cut('before-submit');
        if (here('before-submit')) await fire('before-submit');
        gate('remote');
        const id = await o.backend.submit(tx);
        submitted = true;
        if (tx?.id) submittedIds.add(String(tx.id).replace(/^0x/, ''));
        if (B && acceptedAt === undefined) { try { acceptedAt = await o.backend.now(); } catch { /* lab clock */ } }
        if (at('after-submit')) await cut('after-submit');
        if (here('after-submit')) await fire('after-submit', true);
        if (at('wallet-submit-error')) {
          probe.reached = true;
          if (o.method !== 'block') await cut('wallet-submit-error');
          throw new Error('wallet: connection lost after sending the transaction (ECONNRESET)');
        }
        if (at('after-return')) armedAfterReturn = true;
        if (at('indexer-cut')) probe.outage = true;
        returned = true;
        return id;
      },
    },
    publicDataProvider: {
      async queryTx(txId: string) { return indexerCall(() => o.backend.queryTx(txId), [txId]); },
      async watchForTxData(txId: string) {
        // midnight-js waits forever; the lab bounds it by waitMs (a DApp page stuck here is then closed by its user)
        const until = Date.now() + o.waitMs;
        for (;;) {
          const r = await indexerCall(() => o.backend.queryTx(txId), [txId]);
          if (r) return r;
          if (Date.now() > until) throw new Error(`watchForTxData: ${txId.slice(0, 8)}… not seen within ${o.waitMs} ms`);
          await sleep(o.pollMs);
        }
      },
    },
    indexer: {
      observe: async (ids: string[]) => { const a = await indexerCall(() => o.backend.observe(ids), ids); return { time: new Date(a.time), found: a.found, network: a.network }; },
      genesis: async () => indexerCall(() => o.backend.genesis()),
    },
    indexerFetch,
  };
  if (o.reader === 'graphql') providers.indexer = indexerChain('http://lab-indexer.invalid/api/v4/graphql', 10_000, indexerFetch);

  return {
    providers,
    probe,
    instrumentStore,
    /** The lab ends an indexer outage (scene 8) and a bench outage (offline / indexer-stop). */
    endOutage() { probe.outage = false; if (down) { down = null; } },
    /** LAB4: the host begins a call (the bench point call-start fires at its first provider call). */
    beginCall() { callBegun = true; },
    /** LAB4: the bench point after-call (the call returned ok): the bench script fires it; dead kinds are then killed by the host. */
    fireAfterCall() { if (B && B.point === 'after-call' && !bp!.fired) { bp!.fired = true; probe.reached = true; if (!dead) down = B.kind === 'offline' ? 'all' : B.kind === 'indexer-stop' ? 'indexer' : null; } },
    get blocked() { return blocked; },
  };
}
export type Proxy = ReturnType<typeof makeProxy>;
