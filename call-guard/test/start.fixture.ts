// Fake world for test/start.*.ts: a chain, a wallet / node, a midnight-js-like SDK and findDeployedContract, kept in a
// plain object (in-process) or in JSON files (start.child.ts, across a SIGKILL). The start path itself is run as a
// DApp would run it; only StartEnvironment fills in what a browser gives (journal, locks, Level backend, secret).
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { onlyBalances } from '../src/providers.ts';

export const ADDR = 'a1'.repeat(32);
export const PSID = 'voter';
export const COIN = 'c0'.repeat(32);
export const GENESIS = 'ab'.repeat(32);
export const PW = 'Start-Test-Pass!x9Q';

export interface World {
  /** txId -> block height (landed) */ landed: Record<string, number>;
  /** txId -> true: handed to the node, not in a block yet */ mempool: Record<string, true>;
  chainTime: number; offline: boolean; landOnSubmit: boolean;
  /** another network (a re-created chain): genesis differs */ genesis?: string;
}
export interface WorldIo { read(): World; write(w: World): void }

export const memoryWorld = (): WorldIo => {
  let w: World = { landed: {}, mempool: {}, chainTime: Date.parse('2026-12-22T00:00:00Z'), offline: false, landOnSubmit: true };
  return { read: () => w, write: (n) => { w = n; } };
};
export const fileWorld = (file: string): WorldIo => ({
  read: () => existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { landed: {}, mempool: {}, chainTime: Date.parse('2026-12-22T00:00:00Z'), offline: false, landOnSubmit: true },
  write: (w) => { writeFileSync(file + '.tmp', JSON.stringify(w)); renameSync(file + '.tmp', file); },
});
export const edit = (io: WorldIo, f: (w: World) => void) => { const w = io.read(); f(w); io.write(w); };

/** refuse (S8): the wallet answers DAppConnectorAPIError Rejected, 'before' relaying anything or 'after-relay' (the node has the bytes); 'untyped': { code: 'Rejected' } with no type, before relaying. */
export interface Hooks { /** The prover is asked. */ proved?: () => void; /** The sdk can write a transaction down and read it back (I47, I152); without it nothing is ever sent again. */ bytes?: true; /** I55: what the circuit returns (default: [its name]) */ returns?: { value: unknown }; /** I54: the proof / the wallet's balancing answers when this resolves (never, for new Promise(() => {})) */ prove?: Promise<unknown>; balance?: Promise<unknown>; /** The wallet is asked to balance. */ asked?: () => void; afterSubmit?: (txId: string) => void; beforeSubmit?: (tx?: { id: string; ttl?: number }) => void; buildThrows?: Error; nextState?: (cur: any) => any; refuse?: 'before' | 'after-relay' | 'untyped'; /** I49: the wallet has the bytes and answers when this resolves (never, for new Promise(() => {})) */ answer?: Promise<unknown> }
const rejected = () => Object.assign(new Error('user rejected the transaction'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'user' });

export function fakeChain(io: WorldIo) {
  return {
    async genesis() { const w = io.read(); if (w.offline) throw new Error('fetch failed'); return w.genesis ?? GENESIS; },
    async anchor() { const w = io.read(); if (w.offline) throw new Error('fetch failed'); return { height: Object.keys(w.landed).length + 1, blockHash: 'b1'.repeat(32), chainTime: new Date(w.chainTime).toISOString() }; },
    async observe(txIds: string[]) {
      const w = io.read();
      if (w.offline) throw new Error('fetch failed');
      const id = txIds.find((t) => w.landed[t] !== undefined);
      return { time: new Date(w.chainTime), network: w.genesis ?? GENESIS, found: id ? { txId: id, status: 'SucceedEntirely' as const, blockHeight: w.landed[id] } : null };
    },
  };
}

/** The DApp's own providers (no privateStateProvider: the start path puts the vault there). */
export function fakeProviders(io: WorldIo, hooks: Hooks = {}, config: Record<string, unknown> = { networkId: 'undeployed' }) {
  return {
    config, proofProvider: { async proveTx<T>(tx: T): Promise<T> { hooks.proved?.(); return tx; } },
    walletProvider: { getCoinPublicKey: () => COIN, getEncryptionPublicKey: () => 'e0'.repeat(32), balanceTx: onlyBalances(async (tx: { id: string }) => { hooks.asked?.(); if (hooks.balance) await hooks.balance; return tx; }) },
    midnightProvider: {
      async submitTx(tx: { id: string; ttl?: number }) {
        hooks.beforeSubmit?.(tx);
        if (tx.ttl !== undefined && tx.ttl < io.read().chainTime) throw Object.assign(new Error('1010: Invalid Transaction: Custom error: 196'), { code: 1010 }); // no node takes one whose time is over
        if (hooks.refuse === 'before') throw rejected();
        if (hooks.refuse === 'untyped') throw Object.assign(new Error('rejected'), { code: 'Rejected' });
        edit(io, (w) => { if (w.landOnSubmit) w.landed[tx.id] = Object.keys(w.landed).length + 1; else w.mempool[tx.id] = true; });
        hooks.afterSubmit?.(tx.id);
        if (hooks.answer) await hooks.answer;
        if (hooks.refuse === 'after-relay') throw rejected();
        return tx.id;
      },
    },
  };
}

/** What call-guard needs from midnight-js (Sdk), reading the private state the way 6.0.0 does: forContract(addr).get(id). */
export function fakeSdk(io: WorldIo, hooks: Hooks = {}) {
  return {
    era: 'v9',
    async createUnprovenCallTx(p: any, o: any) {
      if (hooks.buildThrows) throw hooks.buildThrows;
      if ('privateStateId' in o && o.privateStateId === undefined) throw new Error("privateStateId is there but undefined"); // as midnight-js-contracts 6.0.0
      const cur = 'privateStateId' in o ? await p.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId) : undefined;
      const next = !('privateStateId' in o) ? undefined : hooks.nextState ? hooks.nextState(cur) : { votes: (cur?.votes ?? 0) + 1, secret: cur?.secret ?? 's' };
      return { private: { nextPrivateState: next, result: hooks.returns ? hooks.returns.value : [o.circuitId], unprovenTx: { id: randomBytes(32).toString('hex'), ttl: io.read().chainTime + 600_000 } }, public: { nextContractState: 'cs' } };
    },
    async submitTxAsync(p: any, o: any) { if (hooks.prove) await hooks.prove; const tx = await (p.proofProvider?.proveTx?.(o.unprovenTx) ?? o.unprovenTx); return p.midnightProvider.submitTx(await (p.walletProvider?.balanceTx?.(tx) ?? tx)); },
    inspect: (tx: any) => ({ txIds: [tx.id], ttl: tx.ttl, zswap: [], dust: [] }),
    ...(hooks.bytes ? { txBytes: (tx: any) => new TextEncoder().encode(JSON.stringify(tx)), fromBytes: async (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)) } : {}),
  };
}

/** findDeployedContract as midnight-js-contracts 6.0.0 does it (dist/index.js 5110-5122, 5250-5260), minus the chain. */
export function fakeFind(calls: { n: number } = { n: 0 }, key: unknown = { tag: 'schnorr', value: 'fe'.repeat(32) }) {
  return async (p: any, o: any) => {
    calls.n++;
    const ps = p.privateStateProvider;
    let signingKey = await ps.getSigningKey(o.contractAddress);
    if (!signingKey) { signingKey = key; await ps.setSigningKey(o.contractAddress, signingKey); }
    if ('initialPrivateState' in o) await ps.forContract(o.contractAddress).set(o.privateStateId, o.initialPrivateState);
    const initialPrivateState = !('privateStateId' in o) ? undefined : await ps.forContract(o.contractAddress).get(o.privateStateId);
    if (initialPrivateState === null) { const e = new Error(`No private state found at private state ID '${o.privateStateId}'`); e.name = 'PrivateStateNotFoundError'; throw e; }
    const unguarded = async () => { throw new Error('the unguarded handle was called'); };
    return { era: 'v9', compiledContract: o.compiledContract, contractAddress: o.contractAddress, callTx: { vote: unguarded, reveal: unguarded }, deployTxData: { era: 'v9', private: { signingKey, initialPrivateState }, public: { contractAddress: o.contractAddress } } };
  };
}

/** The vault under the app's view (Vault.forApp): what the guard, the backup and the deployments go through. For a test that cuts between its steps. */
export const rawVault = (v: unknown): any => Object.getPrototypeOf(v as object);

/** An advice sentence without the words that say which request it is about (start/advice.ts aboutWhen): those hold the time of the test run. */
export const bare = <T extends string | undefined>(text: T): T => (text === undefined ? text : text.replace(/ \((?:[^()]* )?\d\d:\d\d:\d\d에 누른 요청\)$| \(the request of [^()]*\d\d:\d\d:\d\d\)$/, '')) as T;
