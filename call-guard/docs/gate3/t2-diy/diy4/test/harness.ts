// Test rig: the official Level private state provider (real, on disk), the REAL compiled
// private-counter contract (testkit-js fixture, compiler 0.37 / runtime 0.22) executed by compact-runtime,
// and a fake chain + fake wallet that follow the order midnight-js 6.0.0 uses in callTx:
//   get(private state) -> run circuit (witnesses) -> midnightProvider.submitTx -> watchForTxData -> set(next state).
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import * as rt from '@midnight-ntwrk/compact-runtime';
// @ts-ignore fixture is untyped generated JS
import { Contract, ledger } from '../node_modules/@midnightntwrk/testkit-js/dist/fixtures/hf/private-counter-twin/compiled/contract/index.js';
import { PrivateStateGuard, type GuardOptions } from '../src/index.ts';

export const ADDR = 'ab'.repeat(32);
export const PSID = 'counter';
export const PASSWORD = 'Tq7!kzR-w9Lm_pX2vBn';
export const COIN = '11'.repeat(32);

export type PS = { step: bigint; calls: bigint };
export class WatchTimeoutError extends Error { name = 'WatchTimeoutError'; }

/** Shared "network": survives page reloads (new Rig instances share it). */
export class Chain {
  txs = new Map<string, { status: string; apply: () => void }>();
  contractState: any;
  clock = 1_000_000;
  async init() {
    const c = new Contract<PS>({ localIncrement: (ctx: any) => [{ ...ctx.privateState, calls: ctx.privateState.calls + 1n }, ctx.privateState.step] } as any);
    const init = await c.initialState({ initialPrivateState: { step: 1n, calls: 0n }, initialZswapLocalState: { coinPublicKey: COIN } } as any);
    this.contractState = init.currentContractState.data;
  }
  value = () => Number(ledger(this.contractState).round);
}

export type Hooks = {
  /** return 'hang' to simulate the process dying at this point (promise never settles). */
  afterSubmitSent?: () => 'hang' | void;
  beforeSubmitSent?: () => 'hang' | void;
  submitThrows?: () => Error | void;
  txStatus?: () => string;
  afterFinalizedBeforeSet?: () => 'hang' | void;
  indexerDown?: () => boolean;
  /** the process dies while proving: witnesses ran, nothing was submitted */
  duringProve?: () => 'hang' | void;
  /** the tx reaches the chain but the wallet's reply is lost (cut connection) */
  lostReply?: () => boolean;
};

let n = 0;
export function makeRig(dir: string, chain: Chain, hooks: Hooks = {}, extra: Partial<GuardOptions> = {}) {
  const level = levelPrivateStateProvider<string, any>({
    midnightDbName: join(dir, 'db'), accountId: COIN, privateStoragePasswordProvider: () => PASSWORD,
  });
  const publicDataProvider: any = {
    watchForTxData: async (id: string, o?: { maxWaitMs?: number }) => {
      if (hooks.indexerDown?.()) throw new Error('indexer unreachable');
      const t = chain.txs.get(id);
      if (!t) throw new WatchTimeoutError('timeout');
      return { status: t.status, identifiers: [id] };
    },
  };
  const base = { privateStateProvider: level, publicDataProvider, midnightProvider: undefined as any };
  const guard = new PrivateStateGuard({
    privateStateProvider: level, publicDataProvider, contractAddress: ADDR, ttlSeconds: 600, graceSeconds: 60,
    identify: (tx: any) => tx.id, now: () => chain.clock, warn: (m) => { rig.warnings.push(m); },
    withLock: async (_n, fn) => fn(), // per-rig lock: a "dead" page must not hold the lock of the next one
    ...extra,
  });
  const contract = new Contract<PS>(guard.witnesses({
    localIncrement: (ctx: any) => [{ ...ctx.privateState, calls: ctx.privateState.calls + 1n }, ctx.privateState.step],
  }) as any);
  const wallet = {
    supportedEras: ['v9'],
    submitTx: async (tx: any) => {
      if (hooks.beforeSubmitSent?.() === 'hang') await new Promise(() => {});
      const err = hooks.submitThrows?.(); if (err) throw err;
      const id = tx.id as string;
      const status = hooks.txStatus?.() ?? 'SucceedEntirely';
      chain.txs.set(id, { status, apply: tx.apply });
      if (status === 'SucceedEntirely') tx.apply();
      if (hooks.afterSubmitSent?.() === 'hang') await new Promise(() => {});
      if (hooks.lostReply?.()) throw new Error('connection reset');
      return id;
    },
  };
  const providers = guard.providers({ ...base, midnightProvider: wallet } as any) as any;
  // What midnight-js 6.0.0 callTx does, in the same order (see contracts/dist/index.js `Submit`).
  const official = async (circuit: string) => {
    const psView = providers.privateStateProvider.forContract(ADDR);
    const ps: PS | null = await psView.get(PSID);
    if (!ps) throw new Error('no private state');
    const ctx = rt.createCircuitContext({ circuitId: circuit, contractAddress: ADDR, coinPublicKeyOrZswapState: COIN, contractState: chain.contractState, privateState: ps } as any);
    const r = await (contract as any).circuits[circuit](ctx);
    const next: PS = r.context.callContext.currentPrivateState;
    const nextData = r.context.callContext.currentQueryContext.state.state;
    if (hooks.duringProve?.() === 'hang') await new Promise(() => {});
    const id = `tx${++n}-${Math.random().toString(36).slice(2)}`;
    const txId = await providers.midnightProvider.submitTx({ id, apply: () => { chain.contractState = new rt.ChargedState(nextData); } });
    const rec = await providers.publicDataProvider.watchForTxData(txId);
    if (rec.status !== 'SucceedEntirely') throw Object.assign(new Error('TxFailedError'), { privateState: next, record: rec });
    if (hooks.afterFinalizedBeforeSet?.() === 'hang') await new Promise(() => {});
    await psView.set(PSID, next);
    return { txId, next };
  };
  const callTx = { increment: () => official('increment') };
  const rig = {
    guard, level, providers, chain, dir, warnings: [] as string[], callTx,
    contract: guard.wrapContract({ callTx }, PSID),
    state: async () => (await level.forContract(ADDR).get(PSID)) as PS | null,
    seed: async (ps: PS = { step: 1n, calls: 0n }) => { await level.forContract(ADDR).set(PSID, ps); },
  };
  return rig;
}
export const tmp = () => mkdtempSync(join(tmpdir(), 'psg-'));
