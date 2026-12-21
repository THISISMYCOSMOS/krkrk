// Fakes for the network side only. Private state goes through the REAL official Level provider.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import type { FinalizedTx, MidnightProviders, PrivateStateProvider } from '@midnightntwrk/midnight-js-types';
import type { Pipeline } from '../src/types.ts';

export const ADDR = 'ab'.repeat(32);
export const PSID = 'counterPrivateState';
export type PS = { privateCounter: number };

type Status = 'SucceedEntirely' | 'FailEntirely' | 'FailFallible';
interface ChainData {
  mempool: { id: string; hex: string }[];
  blocks: { id: string; status: Status; height: number }[];
  rejectNext: number; // node-side: drop the next N submissions on the floor and throw (connection cut before delivery)
  loseReplyNext: number; // deliver, then throw (reply lost)
  failNext: Status | null;
}

/** A node + indexer pair. With `file`, it lives on disk, so a killed process and a new one share it. */
export class FakeChain {
  readonly file: string | undefined;
  #mem: ChainData = { mempool: [], blocks: [], rejectNext: 0, loseReplyNext: 0, failNext: null };
  submits = 0;
  constructor(file?: string) {
    this.file = file;
    if (file && !existsSync(file)) this.save(this.#mem);
  }
  load(): ChainData {
    return this.file ? (JSON.parse(readFileSync(this.file, 'utf8')) as ChainData) : this.#mem;
  }
  save(d: ChainData) {
    if (this.file) writeFileSync(this.file, JSON.stringify(d));
    else this.#mem = d;
  }
  update(f: (d: ChainData) => void) {
    const d = this.load();
    f(d);
    this.save(d);
  }
  submitTx = async (tx: FinalizedTx): Promise<string> => {
    this.submits++;
    const hex = Buffer.from(tx.serialize()).toString('hex');
    const id = idOf(hex);
    const d = this.load();
    if (d.rejectNext > 0) {
      d.rejectNext--;
      this.save(d);
      throw Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' });
    }
    const known = d.mempool.some((m) => m.id === id) || d.blocks.some((b) => b.id === id);
    if (!known) d.mempool.push({ id, hex });
    let lose = false;
    if (d.loseReplyNext > 0) {
      d.loseReplyNext--;
      lose = true;
    }
    this.save(d);
    if (known) throw new Error('1010: Invalid Transaction: already imported');
    if (lose) throw Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' });
    return id;
  };
  /** Include everything in the mempool. */
  mine() {
    this.update((d) => {
      if (d.mempool.length === 0) return;
      for (const m of d.mempool) {
        d.blocks.push({ id: m.id, status: d.failNext ?? 'SucceedEntirely', height: d.blocks.length + 1 });
      }
      d.mempool = [];
      d.failNext = null;
    });
  }
  dropMempool() {
    this.update((d) => (d.mempool = []));
  }
  included(): number {
    return this.load().blocks.length;
  }
  watchForTxData = async (txId: string, opts?: { maxWaitMs?: number }) => {
    const end = opts?.maxWaitMs === undefined ? Infinity : Date.now() + opts.maxWaitMs;
    for (;;) {
      const b = this.load().blocks.find((x) => x.id === txId);
      if (b) return { txId, identifiers: [txId], status: b.status, blockHeight: b.height, era: 'v9' } as never;
      if (Date.now() >= end) {
        throw Object.assign(new Error(`watch timed out for ${txId}`), { code: 'MIDNIGHT_JS_PR_WATCH_TIMED_OUT' });
      }
      await new Promise((r) => setTimeout(r, 20));
    }
  };
}

const idOf = (hex: string) => `00${hex.slice(0, 62).padEnd(62, '0')}`;

/** A finalized transaction handle stand-in: only what the library touches. */
const fakeTx = (hex: string): FinalizedTx =>
  ({ era: 'v9', stage: 'Finalized', serialize: () => Uint8Array.from(Buffer.from(hex, 'hex')) }) as unknown as FinalizedTx;

/**
 * The call pipeline without ZK: build runs the counter witness (privateCounter + 1) on the stored
 * state, submit hands a fresh transaction to whatever midnightProvider it is given, as submitTxAsync does.
 */
export const fakePipeline: Partial<Pipeline> = {
  async build(providers, o) {
    const prev = (await providers.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId)) as PS | null;
    if (!prev) throw Object.assign(new Error('private state not found'), { code: 'MIDNIGHT_JS_C_PRIVATE_STATE_NOT_FOUND' });
    return { unprovenTx: {} as never, nextPrivateState: { privateCounter: prev.privateCounter + 1 }, result: [] };
  },
  submit: (providers, _u, _c) => providers.midnightProvider.submitTx(fakeTx(randomBytes(40).toString('hex'))),
  txIds: (tx) => [idOf(Buffer.from(tx.serialize()).toString('hex'))],
  encode: (tx) => ({ era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex') }),
  decode: (s) => fakeTx(s.hex),
};

export const PASSWORD = 'Dev1ce-A-Storage-Pa$$w0rd';

/** The official Level provider on disk. A new instance on the same directory = a page reload. */
export function level(dir: string, password = PASSWORD, accountId = 'acct'): PrivateStateProvider<string, unknown> {
  return levelPrivateStateProvider<string, unknown>({
    midnightDbName: dir,
    privateStoragePasswordProvider: () => password,
    accountId,
  });
}

export function providersFor(psp: PrivateStateProvider<string, unknown>, chain: FakeChain): MidnightProviders {
  return {
    privateStateProvider: psp,
    publicDataProvider: { watchForTxData: chain.watchForTxData } as never,
    midnightProvider: { supportedEras: ['v9'], submitTx: chain.submitTx },
    walletProvider: {} as never,
    proofProvider: {} as never,
    zkConfigProvider: {} as never,
    config: { networkId: 'undeployed', ttlSeconds: 60 },
  } as unknown as MidnightProviders;
}
