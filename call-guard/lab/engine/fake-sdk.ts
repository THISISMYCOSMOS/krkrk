// lab fake contract SDK (chain 'fake'). Same shapes as the fake SDK of test/calltx.unit.ts (createUnprovenCallTx /
// submitTxAsync / inspect, nextPrivateState with marker bytes, hex tx ids, TTL in ms) plus submitCallTx, the
// midnight-js call a plain DApp makes. Every chain, proof and wallet step goes through the providers it is given
// (the lab proxy): createUnprovenCallTx reads the private state, submitTxAsync proves (proofProvider), balances
// (walletProvider, which sets the TTL) and submits (midnightProvider); submitCallTx then waits for the block
// (publicDataProvider) and stores the new private state (privateStateProvider).
//
// The contract: one circuit `increment`, private state { count: bigint, secret: <marker>, sk: <marker bytes> }.
// After k landed calls the private state is stateOf(k, marker) (k = 0: no state). No node: imports.
// E13 (scene 28): findDeployedContract does only the private-state step of midnight-js-contracts 6.0.0, branch for branch
// (setOrGetInitialPrivateState, dist/index.js 5218–5268; test/lab/n1-join.ts pins those lines in the installed package):
// initialPrivateState present -> stored as is with no look at what was there (5253); absent -> the stored state, or
// PrivateStateNotFoundError if none (5258). The chain part of find (deploy record, verifier keys) is not modelled.
import type { FakeTx } from './fake-chain.ts';
import { hex } from './fake-chain.ts';
import type { LabSdk } from './contract.ts';

const te = new TextEncoder();
/** The private state after k landed increments (null for k = 0). */
export function stateOf(k: number, marker: string): unknown {
  return k === 0 ? null : { count: BigInt(k), secret: marker, sk: te.encode(`sk:${marker}`) };
}
const psOf = (providers: any, addr: string) => (providers.privateStateProvider.forContract ? providers.privateStateProvider.forContract(addr) : providers.privateStateProvider);

export function fakeSdk(o: { marker: string; era: string }): LabSdk {
  const sdk: LabSdk = {
    era: o.era,
    async createUnprovenCallTx(providers: any, options: any) {
      const { contractAddress, privateStateId, circuitId } = options;
      await providers.zkConfigProvider.get(circuitId);
      const prev: any = await psOf(providers, contractAddress).get(privateStateId);
      const count = prev && typeof prev.count === 'bigint' ? prev.count : 0n;
      const nextPrivateState = { count: count + 1n, secret: o.marker, sk: te.encode(`sk:${o.marker}`) };
      const unprovenTx: FakeTx = { kind: 'lab-fake-tx', stage: 'unproven', id: hex(), ttl: 0, contract: contractAddress, psid: privateStateId, circuit: circuitId, era: o.era };
      return { private: { nextPrivateState, result: [String(count + 1n)], unprovenTx }, public: { nextContractState: `cs-${unprovenTx.id.slice(0, 8)}`, publicTranscript: [] } };
    },
    async submitTxAsync(providers: any, options: any) {
      const proven = await providers.proofProvider.proveTx(options.unprovenTx);
      const finalized = await providers.walletProvider.balanceTx(proven);
      return providers.midnightProvider.submitTx(finalized);
    },
    async submitCallTx(providers: any, options: any) {
      const built = await sdk.createUnprovenCallTx(providers, options);
      const txId = await sdk.submitTxAsync(providers, { unprovenTx: built.private.unprovenTx, circuitId: options.circuitId });
      const data = await providers.publicDataProvider.watchForTxData(txId);
      if (data.status !== 'SucceedEntirely') throw new Error(`call failed on chain: ${data.status}`);
      await psOf(providers, options.contractAddress).set(options.privateStateId, built.private.nextPrivateState);
      return { public: { ...data }, private: { nextPrivateState: built.private.nextPrivateState, result: built.private.result } };
    },
    async findDeployedContract(providers: any, options: any) {
      const ps = psOf(providers, options.contractAddress);
      let initialPrivateState: unknown;
      if ('privateStateId' in options) {
        const { privateStateId } = options;
        if (privateStateId === undefined || privateStateId === null) throw Object.assign(new Error("'privateStateId' was given as undefined"), { name: 'InvalidArgumentError' });
        if ('initialPrivateState' in options) { await ps.set(privateStateId, options.initialPrivateState); initialPrivateState = options.initialPrivateState; }
        else {
          const cur = await ps.get(privateStateId);
          if (cur === undefined || cur === null) throw Object.assign(new Error(`No private state found at private state ID '${privateStateId}'`), { name: 'PrivateStateNotFoundError' });
          initialPrivateState = cur;
        }
      } else if ('initialPrivateState' in options) throw Object.assign(new Error("'initialPrivateState' was defined for contract find while 'privateStateId' was undefined"), { name: 'IncompleteFindContractPrivateStateConfig' });
      return { deployTxData: { private: { initialPrivateState } } };
    },
    inspect(finalized: any) {
      if (finalized?.kind !== 'lab-fake-tx') throw new Error('inspect: not a lab tx');
      return { txIds: [finalized.id], ttl: finalized.ttl || undefined, zswap: [], dust: [], fallibleIn: [1] }; // fake-chain.ts FAILED_SEGMENTS
    },
  };
  return sdk;
}
