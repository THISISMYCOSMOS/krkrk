// T3 devnet layer (TEST-DESIGN T3, COMPLETION-CRITERIA-V2 G3 "devnet"): the bench cells of BENCH.md on the shared local
// devnet (node :9944, indexer :8088, proof server :6300; never restarted here), app = example-counter with its private
// witness as ported to midnight-js 6 in the control's integration (contract dist copied to /home/user/t3-work/apps/counter,
// node_modules = the one module tree every arm uses). Devices run in this process (method 'block', as the lab's @block):
// a device is cut off at the bench point by its providers proxy (this file), exactly the points and kinds of
// lab/engine/proxy.ts, over REAL providers:
//   proof server (httpClientProofProvider), wallet (testkit MidnightWalletProvider on a funded genesis seed, one wallet
//   for all devices: the wallet is outside the device, like a browser extension), indexer (indexerPublicDataProvider;
//   E3 = call-guard's own indexerChain from the pinned tgz over the gated fetch), zk config (NodeZkConfigProvider: local
//   files, not gated), the private-state stores in the device folder.
// Devnet-only differences (said in the result file): time = wall clock; an outage ends 30 s (outageMs) after it began
// or when the lab ends it, each refused call takes 1 s; watchForTxData = the real one in windows of <= 3 s so that an
// outage or a bench point can act between windows (bounded by maxWaitMs if given, else by waitMs); ttlSeconds 60,
// margins 30 s for every arm (call-guard ttlMarginMs, journal-c via timing, the control's clockSkewMs).
//   node lab/t3/devnet.ts setup                      (wallet sync + deploy once; address in /home/user/t3-work)
//   node lab/t3/devnet.ts run --plan FILE --out DIR  (plan: JSON lines {subject, cell, run, of, source?})
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import WebSocket from 'ws';
import pino from 'pino';
import { MidnightWalletProvider, logger as testkitLogger } from '@midnightntwrk/testkit-js';
import { indexerPublicDataProvider } from '@midnightntwrk/midnight-js-indexer-public-data-provider';
import { httpClientProofProvider } from '@midnightntwrk/midnight-js-http-client-proof-provider';
import { NodeZkConfigProvider } from '@midnightntwrk/midnight-js-node-zk-config-provider';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import * as MJC from '@midnightntwrk/midnight-js-contracts';
import { CompiledContract } from '@midnightntwrk/midnight-js-protocol/v9/compact-js';
import { ContractState } from '@midnightntwrk/midnight-js-protocol/v9/compact-runtime';
import { Transaction } from '@midnightntwrk/ledger-v9';
import { indexerChain } from '../subjects/t3/node_modules/@proof-kit/call-guard/dist/src/chain/indexer.js';
import { nullifiersOf } from '../subjects/t3/node_modules/@proof-kit/call-guard/dist/src/core/nullifiers.js';
import { stateHash } from '../../src/index.ts';
import { nodeStorage } from '../engine/kv-node.ts';
import { stateKv, type Dev, type DeviceSpec, type Host, type LabRun } from '../engine/host.ts';
import { DEAD_KINDS, LabCut, LabWalletRejected, type BenchPoint, type Probe } from '../engine/proxy.ts';
import type { IndexerFetch, Kv, LabContext, LabSdk, LabSubject, PrivateStateLike } from '../engine/contract.ts';
import { readGrid, expand, plan as gridPlan, type BenchRunPlan } from '../bench/spec.ts';
import { obrSubject } from '../subjects/t3/obr.ts';
import { cgSubject } from '../subjects/t3/cg.ts';
import { subjects as registered } from '../subjects/index.ts';
import { SCENES, planOf } from './sources.ts';
import { runDevnetCell, type DevnetChainLike } from './devnet-cell.ts';
import { check } from '../judge/check.ts';

(globalThis as any).WebSocket ??= WebSocket;
try { (testkitLogger as any).level = process.env.LOGLEVEL ?? 'warn'; } catch { /* older testkit */ }
export const INDEXER = 'http://127.0.0.1:8088/api/v4/graphql', INDEXER_WS = 'ws://127.0.0.1:8088/api/v4/graphql/ws';
const NODE = 'http://127.0.0.1:9944', PROOF = 'http://127.0.0.1:6300';
export const WORK = '/home/user/t3-work';
const APP = path.join(WORK, 'apps', 'counter', 'dist');
const ZK = path.join(APP, 'managed', 'counter');
export const PSID = 'counterPrivateState';
// waitMs 15 s: the block wait of a live call (call-guard waitMs; the lab's bound on watchForTxData without maxWaitMs).
// On this devnet the wallet's submit returns once the tx is in a block, and the indexer shows it ~1 s later.
export const DEVNET = { ttlSeconds: 60, ttlMarginMs: 30_000, waitMs: 15_000, pollMs: 1_000, callTimeoutMs: 300_000, blockMs: 6_000 };
const INITIAL = { privateCounter: 0 };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const short = (e: unknown) => String((e as any)?.message ?? e).replace(/\s+/g, ' ').slice(0, 160);
const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);

const env = { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: INDEXER, indexerWS: INDEXER_WS, node: NODE, nodeWS: NODE.replace(/^http/, 'ws'), proofServer: PROOF, faucet: undefined };
const app: any = await import(pathToFileURL(path.join(APP, 'index.js')).href);
export const compiled: any = CompiledContract.make('counter', app.Counter.Contract).pipe(CompiledContract.withWitnesses(app.witnesses as never), CompiledContract.withCompiledFileAssets(ZK));

async function gql(query: string, variables: Record<string, unknown> = {}) {
  const r = await fetch(INDEXER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(10_000) });
  const j: any = await r.json(); if (j.errors?.length) throw new Error(`indexer: ${j.errors[0].message}`); return j.data;
}
export const norm = (id: string) => String(id).replace(/^0x/, '').toLowerCase();
const idsOf = (tx: any): string[] => { try { return [...(tx.deserialize({ v9: Transaction }) as any).identifiers()].map((s: any) => norm(String(s))); } catch { return []; } };

// ---------------------------------------------------------------- real providers (one set per process)
export interface Real { wallet: any; pdp: any; zk: any; proof: any; coin: string; address: string; genesis: string }
export async function realProviders(seedNo = Number(process.env.T3_SEED_NO ?? 1)): Promise<Real> {
  const seed = '0'.repeat(63) + String(seedNo);
  const logger = pino({ level: process.env.LOGLEVEL ?? 'warn' });
  const wallet: any = await MidnightWalletProvider.build(logger, env as any, seed);
  log(`wallet seed …0${seedNo}: starting and syncing`);
  await wallet.start(true);
  const zk = new NodeZkConfigProvider(ZK);
  const pdp = indexerPublicDataProvider(INDEXER, INDEXER_WS);
  const proof = httpClientProofProvider(PROOF, zk);
  const g = await gql('{ block(offset: { height: 0 }) { hash } }');
  const addrFile = path.join(WORK, 'counter-address.txt');
  const address = existsSync(addrFile) ? readFileSync(addrFile, 'utf8').trim() : '';
  return { wallet, pdp, zk, proof, coin: String(wallet.getCoinPublicKey()), address, genesis: g.block.hash };
}
export async function deploy(real: Real): Promise<string> {
  const providers: any = {
    privateStateProvider: levelPrivateStateProvider({ midnightDbName: path.join(WORK, 'deploy-db'), privateStateStoreName: 'counter-private-state', accountId: real.coin, privateStoragePasswordProvider: () => 'T3-deploy-store-Pass#2026' } as any),
    publicDataProvider: real.pdp, zkConfigProvider: real.zk, proofProvider: real.proof, walletProvider: real.wallet, midnightProvider: real.wallet,
    config: { networkId: 'undeployed', ttlSeconds: 600 },
  };
  const d: any = await MJC.deployContract(providers, { compiledContract: compiled, privateStateId: PSID, initialPrivateState: INITIAL } as any);
  const address = d.deployTxData.public.contractAddress;
  writeFileSync(path.join(WORK, 'counter-address.txt'), address);
  return address;
}
export async function roundOf(real: Real): Promise<bigint | null> {
  const r: any = await real.pdp.queryContractState(real.address);
  return r ? app.Counter.ledger(r.contractState.deserialize({ v9: ContractState }).data).round : null;
}

// ---------------------------------------------------------------- devnet SDK (E1): midnight-js-contracts 6.0.0 + the compiled counter
/** The lab subjects call the SDK without compiledContract and with a flat store view: both are added here, nothing else. */
export function devnetSdk(): LabSdk {
  // midnight-js 6 refuses a provider that does not declare its eras (assertProvidersSupportEra); a lab subject's own
  // submit wrapper (journal-c's) has none: the wallet's eras are added to it, nothing else.
  const eras = (x: any) => (x && !x.supportedEras ? { ...x, supportedEras: ['v8', 'v9'] } : x);
  const fix = (p0: any) => {
    const p = { ...p0, midnightProvider: eras(p0.midnightProvider), walletProvider: eras(p0.walletProvider), proofProvider: eras(p0.proofProvider) };
    return p.privateStateProvider?.forContract ? p : { ...p, privateStateProvider: { ...p.privateStateProvider, forContract: () => p.privateStateProvider } };
  };
  const withC = (o: any) => ({ compiledContract: compiled, ...o });
  return {
    era: 'v9',
    createUnprovenCallTx: (p, o) => MJC.createUnprovenCallTx(fix(p), withC(o)),
    submitTxAsync: (p, o) => MJC.submitTxAsync(fix(p), o),
    submitCallTx: (p, o) => MJC.submitCallTx(fix(p), withC(o)),
    // call-guard 0.1.1-rc2's own inspect (dist/src/guard.js loadSdk), the same code
    inspect(finalized: any) {
      const tx: any = finalized.deserialize({ v9: Transaction });
      const ttls = [...tx.intents.values()].map((i: any) => i.ttl.getTime());
      return { txIds: [...tx.identifiers()].map(String), ttl: ttls.length ? Math.min(...ttls) : undefined, ...nullifiersOf(tx) };
    },
    findDeployedContract: (p, o) => MJC.findDeployedContract(fix(p), withC(o)) as any,
  };
}

// ---------------------------------------------------------------- the chain as the lab counts it
export class DevnetChain implements DevnetChainLike {
  readonly blockMs = DEVNET.blockMs; readonly ttlMs = DEVNET.ttlSeconds * 1000;
  private tracked = new Map<string, { tag: string; ids: string[]; submitted: boolean }>();
  private round0: bigint | null = null; private n: string[] = [];
  private real: Real;
  constructor(real: Real) { this.real = real; }
  get timeMs() { return Date.now(); }
  advance(ms: number) { return sleep(ms); }
  advanceTo(t: number) { return sleep(Math.max(0, t - Date.now())); }
  advancePastTtl(marginMs: number) { return sleep(this.ttlMs + marginMs + 31_000); }
  reset() { this.tracked.clear(); this.n = []; this.round0 = null; void roundOf(this.real).then((r) => { this.round0 = r; }).catch(() => {}); }
  balanced(tag: string, ids: string[]) { if (ids.length && !this.tracked.has(ids[0])) this.tracked.set(ids[0], { tag, ids, submitted: false }); }
  submitted(ids: string[], returned: string) {
    const all = [...ids, norm(returned)];
    for (const t of this.tracked.values()) if (t.ids.some((i) => all.includes(i))) { t.submitted = true; return; }
    this.tracked.set(all[0], { tag: '?', ids: all, submitted: true }); this.n.push('devnet: a submitted tx was not balanced through a device');
  }
  private async status(ids: string[]): Promise<string | null> {
    for (const id of ids) {
      const d = await gql('query ($i: HexEncoded!) { transactions(offset: { identifier: $i }) { ... on RegularTransaction { transactionResult { status } } } }', { i: id });
      const s = (d.transactions ?? []).map((t: any) => t?.transactionResult?.status).find(Boolean);
      if (s) return s;
    }
    return null;
  }
  async counts(tags: Record<'A' | 'B', string>) {
    const st = new Map<string, string | null>();
    const deadline = Date.now() + 30_000;
    for (;;) {
      let waiting = 0;
      for (const [k, t] of this.tracked) { if (st.get(k)) continue; let s: string | null = null; try { s = await this.status(t.ids); } catch (e) { this.n.push(`devnet: status lookup failed: ${short(e)}`); } st.set(k, s); if (!s && t.submitted) waiting++; }
      if (!waiting || Date.now() > deadline) { if (waiting) this.n.push(`devnet: ${waiting} submitted tx(s) not indexed after 30 s`); break; }
      await sleep(2000);
    }
    const landed = { A: 0, B: 0 }; let total = 0, failed = 0, accepted = 0;
    for (const [k, t] of this.tracked) {
      const s = st.get(k);
      if (t.submitted || s) accepted++;
      if (s === 'SUCCESS') { total++; if (t.tag === tags.A) landed.A++; else if (tags.B && t.tag === tags.B) landed.B++; }
      else if (s === 'FAILURE' || s === 'PARTIAL_SUCCESS') failed++;
    }
    try { const r = await roundOf(this.real); if (r !== null && this.round0 !== null) { const dr = Number(r - this.round0); if (dr !== total) this.n.push(`devnet: round moved ${dr}, tracked landed ${total}`); } } catch { /* cross-check only */ }
    return { landed, total, failed, accepted };
  }
  notes() { return this.n; }
}

// ---------------------------------------------------------------- the device proxy (lab/engine/proxy.ts bench part, over real providers)
export function devnetProxy(o: { real: Real; chain: DevnetChain; kv: Kv; bench?: DeviceSpec['bench']; device: string; waitMs: number; pollMs: number; outageMs: number }) {
  const probe: Probe = { reached: false, counts: { prove: 0, balance: 0, submit: 0, get: 0, set: 0, indexer: 0 }, sets: 0, outage: false };
  let blocked = false, submitted = false;
  const B = o.bench;
  if (B) probe.bench = { point: B.point, kind: B.kind, fired: false, refused: 0, outageOver: false, seenBlock: false };
  const bp = probe.bench;
  let bArmed = !!B && B.point !== 'after-call';
  let callBegun = false, returned = false, acceptedAt: number | undefined, fireNext = false;
  let down: 'all' | 'indexer' | null = null, downUntil = 0;
  const submittedIds = new Set<string>();
  const dead = !!B && DEAD_KINDS.includes(B.kind);
  const here = (p: BenchPoint) => bArmed && B!.point === p;
  const refusal = (what: 'remote' | 'indexer') => new Error(what === 'indexer' ? 'indexer: 503 Service Unavailable (lab: indexer stopped)' : 'fetch failed: ENETUNREACH (lab: device offline)');
  const startOutage = (k: 'all' | 'indexer') => { down = k; downUntil = Date.now() + o.outageMs; };
  async function fire(p: BenchPoint, lateAnswer = false): Promise<void> {
    bArmed = false; bp!.fired = true; probe.reached = true;
    const t = Date.now(); bp!.atChainMs = t; if (acceptedAt !== undefined) { bp!.acceptedAt = acceptedAt; bp!.sinceAcceptMs = t - acceptedAt; }
    if (dead) { blocked = true; throw new LabCut(p); }
    if (B!.kind === 'offline') startOutage('all');
    else if (B!.kind === 'indexer-stop') startOutage('indexer');
    else if (B!.kind === 'wallet-reject') throw new LabWalletRejected(p);
    if (lateAnswer && (B!.kind === 'offline' || (B!.kind === 'indexer-stop' && p !== 'during-prove' && p !== 'after-submit'))) throw refusal(B!.kind === 'offline' ? 'remote' : 'indexer');
  }
  async function gate(kind: 'indexer' | 'remote') {
    if (!down || (down === 'indexer' && kind !== 'indexer')) return;
    if (Date.now() >= downUntil) { down = null; bp!.outageOver = true; return; }
    bp!.refused++;
    await sleep(1000);
    throw refusal(down === 'indexer' || kind === 'indexer' ? 'indexer' : 'remote');
  }
  async function benchEnter() {
    if (!bArmed) return;
    if (here('call-start') && callBegun) return fire('call-start');
    if (fireNext && here('after-seen')) return fire('after-seen');
    if (here('in-block-wait') && returned && !bp!.seenBlock && acceptedAt !== undefined && Date.now() >= acceptedAt + (B!.offsetMs ?? 0)) return fire('in-block-wait');
  }
  function showsBlock(ids: string[], r: unknown): boolean {
    if (!submittedIds.size || !ids.some((x) => submittedIds.has(norm(x)))) return false;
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
  async function enter() { if (blocked) throw new LabCut('blocked'); await benchEnter(); }
  async function indexerCall<T>(f: () => Promise<T>, ids: string[] = []): Promise<T> {
    await enter(); probe.counts.indexer++; await gate('indexer');
    return afterIndexer(ids, await f());
  }
  function instrumentStore(p: PrivateStateLike): PrivateStateLike {
    return {
      get: async (id) => { await enter(); probe.counts.get++; return p.get(id); },
      set: async (id, state) => {
        await enter();
        if (submitted && here('before-store')) await fire('before-store');
        await p.set(id, state); probe.counts.set++; probe.sets++;
        if (submitted && here('before-cleanup')) await fire('before-cleanup');
      },
      remove: async (id) => { await enter(); return p.remove(id); },
      clear: async () => { await enter(); return p.clear(); },
    };
  }
  const indexerFetch: IndexerFetch = async (uri, init) => {
    const body = String(init.body);
    const r = await indexerCall(async () => { const x = await fetch(INDEXER, { method: 'POST', headers: init.headers, body, signal: init.signal ?? AbortSignal.timeout(10_000) }); return x.json(); }, [...submittedIds].filter((x) => body.includes(x)));
    return { ok: true, status: 200, json: async () => r };
  };
  const store: PrivateStateLike = { get: (id) => o.kv.get(id), set: (id, s) => o.kv.set(id, s), remove: (id) => o.kv.delete(id), clear: () => o.kv.clear() };
  const isWatchTimeout = (e: any) => e?.code === 'MIDNIGHT_JS_PR_WATCH_TIMED_OUT' || e?.name === 'WatchTimeoutError';
  const pdp: any = new Proxy(o.real.pdp, {
    get(t: any, k: string | symbol) {
      const v = t[k];
      if (k === 'watchForTxData') return async (txId: string, opts?: { maxWaitMs?: number }) => {
        const until = Date.now() + (opts?.maxWaitMs ?? o.waitMs);
        for (;;) {
          const left = until - Date.now();
          try { return await indexerCall(() => t.watchForTxData(txId, { maxWaitMs: Math.max(1, Math.min(left, 3000)) }), [txId]); }
          catch (e) {
            if (!isWatchTimeout(e)) throw e;
            if (Date.now() >= until) { if (opts?.maxWaitMs !== undefined) throw e; throw new Error(`watchForTxData: ${String(txId).slice(0, 8)}… not seen within ${o.waitMs} ms`); }
          }
        }
      };
      if (typeof v !== 'function') return v;
      return (...a: unknown[]) => indexerCall(() => v.apply(t, a), a.filter((x) => typeof x === 'string') as string[]);
    },
  });
  const w = o.real.wallet;
  const providers: any = {
    privateStateProvider: instrumentStore(store),
    zkConfigProvider: o.real.zk,
    proofProvider: {
      supportedEras: o.real.proof.supportedEras,
      async proveTx(tx: any, cfg?: any) {
        await enter(); probe.counts.prove++;
        if (here('before-prove')) await fire('before-prove');
        await gate('remote');
        const proven = await o.real.proof.proveTx(tx, cfg);
        if (blocked) throw new LabCut('blocked');
        if (here('during-prove')) await fire('during-prove', true);
        return proven;
      },
    },
    walletProvider: {
      supportedEras: w.supportedEras,
      async balanceTx(tx: any, ttl?: Date) {
        await enter(); probe.counts.balance++;
        if (here('wallet-entry')) await fire('wallet-entry');
        await gate('remote');
        const fin = await w.balanceTx(tx, ttl);
        o.chain.balanced(o.device, idsOf(fin));
        if (blocked) throw new LabCut('blocked');
        return fin;
      },
      getCoinPublicKey: () => w.getCoinPublicKey(),
      getEncryptionPublicKey: () => w.getEncryptionPublicKey(),
    },
    midnightProvider: {
      supportedEras: w.supportedEras,
      async submitTx(tx: any) {
        await enter(); probe.counts.submit++;
        if (here('before-submit')) await fire('before-submit');
        await gate('remote');
        const ids = idsOf(tx);
        o.chain.balanced(o.device, ids); // a resubmitted tx another device balanced keeps its first tag
        const id = await w.submitTx(tx);
        submitted = true; for (const i of [...ids, norm(id)]) submittedIds.add(i);
        o.chain.submitted(ids, id);
        if (B && acceptedAt === undefined) acceptedAt = Date.now();
        if (here('after-submit')) await fire('after-submit', true);
        if (blocked) throw new LabCut('blocked');
        returned = true;
        return id;
      },
    },
    publicDataProvider: pdp,
    indexerFetch,
    config: { networkId: 'undeployed', ttlSeconds: DEVNET.ttlSeconds },
  };
  // E3 as the lab gives it: observe([]) answers with chain time and network only (the lab's fake reader does; the
  // lab adapters read the anchor and the clock that way). Ids given: call-guard's own indexerChain from the tgz.
  const ic: any = indexerChain(INDEXER, 10_000, indexerFetch as any);
  providers.indexer = { ...ic, observe: async (ids: string[]) => {
    if (ids.length) return ic.observe(ids);
    const r = await indexerFetch(INDEXER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ block { height timestamp hash } g: block(offset: { height: 0 }) { hash } }' }) });
    const d = (await r.json())?.data; const ts = d?.block?.timestamp;
    if (typeof ts !== 'number' || !d?.g?.hash) throw new Error('indexer returned no head block');
    return { time: new Date(ts < 1e12 ? ts * 1000 : ts), found: null, network: d.g.hash };
  } };
  return {
    providers, probe, instrumentStore,
    endOutage() { if (down) down = null; },
    beginCall() { callBegun = true; },
    fireAfterCall() { if (B && B.point === 'after-call' && !bp!.fired) { bp!.fired = true; probe.reached = true; bp!.atChainMs = Date.now(); if (!dead) { if (B.kind === 'offline') startOutage('all'); else if (B.kind === 'indexer-stop') startOutage('indexer'); } } },
    kill() { blocked = true; },
  };
}

// ---------------------------------------------------------------- the host
export class DevnetHost implements Host {
  readonly name = 'devnet'; readonly method = 'block' as const;
  private n = 0;
  readonly subject: LabSubject; readonly lab: LabRun; readonly real: Real; readonly chain: DevnetChain; readonly sdk: LabSdk; readonly root: string;
  constructor(subject: LabSubject, lab: LabRun, real: Real, chain: DevnetChain, sdk: LabSdk, root: string) {
    this.subject = subject; this.lab = lab; this.real = real; this.chain = chain; this.sdk = sdk; this.root = root; mkdirSync(root, { recursive: true });
  }
  newStorage(tag: string) { return path.join(this.root, `${this.subject.name.replace(/[^\w.-]/g, '_')}-${tag}-${++this.n}`); }
  async open(spec: DeviceSpec): Promise<Dev> {
    const lab = this.lab; const storage = nodeStorage(spec.storage); const scope = spec.scope ?? lab.scope;
    const px = devnetProxy({ real: this.real, chain: this.chain, kv: storage.kv(stateKv(scope, lab.scope)), bench: spec.bench, device: spec.storage, waitMs: lab.timing.waitMs, pollMs: lab.timing.pollMs, outageMs: 30_000 });
    const ctx: LabContext = { providers: px.providers, chain: 'devnet', storage, scope, network: { networkId: 'undeployed', genesis: this.real.genesis }, marker: lab.marker, sdk: this.sdk, contract: lab.contract, instrumentStore: px.instrumentStore, timing: lab.timing };
    const d = await this.subject.open(ctx);
    const { address, privateStateId, circuitId } = lab.contract;
    return {
      call: () => { px.beginCall(); return d.call(circuitId, []); },
      recover: () => d.recover(),
      stateHash: () => d.stateHash(address, privateStateId),
      ...(d.exportBackup ? { exportBackup: () => d.exportBackup!() } : {}),
      ...(d.importBackup ? { importBackup: (f: string) => d.importBackup!(f) } : {}),
      ...(d.resolve ? { resolve: (h: any) => d.resolve!(h) } : {}),
      ...(d.labSetState ? { labSetState: (s: unknown) => d.labSetState!(s) } : {}),
      close: () => d.close(),
      kill: async () => { px.kill(); },
      probe: async () => structuredClone(px.probe),
      endOutage: async () => px.endOutage(),
      fireAfterCall: async () => px.fireAfterCall(),
      has: { exportBackup: !!d.exportBackup, importBackup: !!d.importBackup, resolve: !!d.resolve, labSetState: !!d.labSetState },
    };
  }
  async wipe(storage: string) { await nodeStorage(storage).kv('private-state').clear(); }
  async setState(storage: string, scope: string, state: unknown) { await nodeStorage(storage).kv(stateKv(scope, this.lab.scope)).set(this.lab.contract.privateStateId, state); }
  async corruptJournal(): Promise<number> { throw new Error('devnet: not used'); }
  async dispose() { rmSync(this.root, { recursive: true, force: true }); }
}

/** The arms on devnet (same adapters as the lab; devnet parameters only). */
export function devnetSubjects(): Record<string, LabSubject> {
  const obrTime = (ctx: LabContext) => async () => {
    try { const r = await ctx.providers.indexerFetch(INDEXER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ block { timestamp } }' }) }); const ts = (await r.json())?.data?.block?.timestamp; return typeof ts === 'number' ? ts : null; }
    catch { return null; }
  };
  return {
    'plain-sdk': registered['plain-sdk'], 'journal-c': registered['journal-c'], 'journal-c+lock': registered['journal-c+lock'],
    obr: obrSubject({ stateHash, compiledContract: () => compiled, officialPipeline: true, ttlSeconds: DEVNET.ttlSeconds, clockSkewMs: DEVNET.ttlMarginMs, wallClock: true, indexedChainTime: obrTime }),
    'cg-rc2': cgSubject({ stateHash }),
  };
}

/** Device value table for the counter: stateHash({ privateCounter: k }) -> k. */
export function counterTable(max = 60) { const m = new Map<string, number>(); for (let k = 0; k <= max; k++) m.set(stateHash({ privateCounter: k }), k); return m; }

export interface PlanLine { subject: string; cell: string; run: number; of: number; source?: string }
export function planFor(line: PlanLine, grid = readGrid()): { plan: BenchRunPlan; source: string } {
  const sc = SCENES.find((s) => s.key === line.cell);
  if (sc) return { plan: planOf(sc, line.run, line.of, grid.blockMs), source: sc.source };
  const cell = expand(grid).cells.find((c) => c.key === line.cell);
  if (!cell) throw new Error(`devnet: no cell ${line.cell}`);
  return { plan: gridPlan(grid, cell, line.run, line.of), source: 'grid' };
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const arg = (k: string) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : undefined; };
  mkdirSync(WORK, { recursive: true });
  const real = await realProviders();
  log(`wallet synced; coin ${real.coin.slice(0, 12)}…`);
  if (cmd === 'setup') {
    if (!real.address) { const t = Date.now(); real.address = await deploy(real); log(`deployed counter ${real.address} in ${Date.now() - t} ms`); }
    log(`counter ${real.address}; round ${await roundOf(real)}`);
  } else if (cmd === 'run') {
    if (!real.address) throw new Error('devnet: run setup first');
    const out = arg('--out')!; mkdirSync(out, { recursive: true });
    const lines: PlanLine[] = readFileSync(arg('--plan')!, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    const skip = Number(arg('--skip') ?? 0);
    const stopAt = arg('--until') ? Date.parse(arg('--until')!) : Infinity;
    const grid = readGrid(); const subs = devnetSubjects(); const table = counterTable(); const sdk = devnetSdk();
    const chain = new DevnetChain(real);
    const lab: LabRun = { chain: null as any, marker: 'devnet-counter', scope: real.coin, timing: { waitMs: DEVNET.waitMs, pollMs: DEVNET.pollMs, ttlMarginMs: DEVNET.ttlMarginMs }, contract: { address: real.address, privateStateId: PSID, circuitId: 'increment' }, root: path.join(WORK, 'runs') };
    const runs = path.join(out, 'runs.jsonl');
    for (let i = skip; i < lines.length; i++) {
      if (Date.now() > stopAt) { log(`time limit reached before plan line ${i}`); break; }
      const line = lines[i]; const subject = subs[line.subject];
      const { plan, source } = planFor(line, grid);
      const idx = typeof (line as any).idx === 'number' ? (line as any).idx : i;
      // a fresh folder per process and plan line: a killed earlier process may have left its line's folders behind
      const host = new DevnetHost(subject, lab, real, chain, sdk, path.join(lab.root, `${process.pid}-${idx}`));
      const t = Date.now();
      const rec: any = await runDevnetCell({ lab, chain, host, subject, table, grid, plan, method: 'block', source, timeoutMs: DEVNET.callTimeoutMs, initial: INITIAL });
      rec.plan = idx;
      appendFileSync(runs, JSON.stringify(rec) + '\n');
      log(`[${i + 1}/${lines.length}] ${line.subject} ${line.cell} #${line.run} ${Math.round((Date.now() - t) / 1000)} s: next ${rec.obs.next?.ok ? 'ok' : 'FAIL'} chain ${rec.obs.chain.total} dev ${JSON.stringify(rec.obs.devices)} t ${rec.obs.next?.chainMsFromCut ?? '-'} ${rec.obs.notes.slice(0, 2).join(' | ')}`);
      await host.dispose();
    }
    check([runs], { out });
  } else throw new Error('devnet: setup | run');
  await real.wallet.stop().catch(() => {});
  process.exit(0);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
