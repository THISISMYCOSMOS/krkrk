// A fake node + indexer (file-backed so a killed child process and the parent
// see the same chain) and fake createUnprovenCallTx / submitTxAsync, for unit tests.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { LedgerTransaction, WatchTimeoutError, type FinalizedTx } from '@midnightntwrk/midnight-js-types';
import { LEDGER_TRANSACTION_TAGS } from '@midnightntwrk/midnight-js-protocol/version';

type Status = 'SucceedEntirely' | 'FailFallible' | 'FailEntirely';
interface ChainFile {
  pool: string[];
  included: Record<string, Status>;
  submits: number;
  // knobs
  nextStatus: Status;
  dropPool: boolean;
}

export class FakeChain {
  readonly file: string;
  constructor(file: string) {
    this.file = file;
    if (!existsSync(file)) this.save({ pool: [], included: {}, submits: 0, nextStatus: 'SucceedEntirely', dropPool: false });
  }
  load(): ChainFile {
    return JSON.parse(readFileSync(this.file, 'utf8')) as ChainFile;
  }
  save(c: ChainFile): void {
    writeFileSync(this.file, JSON.stringify(c));
  }
  set(patch: Partial<ChainFile>): void {
    this.save({ ...this.load(), ...patch });
  }
  /** Include everything in the pool. */
  mine(): void {
    const c = this.load();
    for (const id of c.pool) c.included[id] = c.nextStatus;
    c.pool = [];
    this.save(c);
  }
  /** Node restarts and forgets its mempool. */
  dropMempool(): void {
    this.set({ pool: [] });
  }
  submit(tx: FinalizedTx): string {
    const id = idOf(tx);
    const c = this.load();
    c.submits += 1;
    if (c.pool.includes(id) || id in c.included) {
      this.save(c);
      throw new Error(`1010: Invalid Transaction: already known ${id}`);
    }
    c.pool.push(id);
    this.save(c);
    return id;
  }
  async watch(id: string, maxWaitMs = 2_147_483_647): Promise<any> {
    const end = Date.now() + maxWaitMs;
    for (;;) {
      const st = this.load().included[id];
      if (st !== undefined) return record(id, st);
      if (Date.now() >= end) throw new WatchTimeoutError('watchForTxData' as any, id as any, maxWaitMs);
      await new Promise((r) => setTimeout(r, 10));
    }
  }
}

const record = (id: string, status: Status) => ({
  era: 'v9',
  status,
  txId: id,
  identifiers: [id],
  txHash: 'aa'.repeat(32),
  blockHeight: 1,
  blockHash: 'bb'.repeat(32),
  segmentStatusMap: undefined,
  unshielded: { created: [], spent: [] },
});

const header = LEDGER_TRANSACTION_TAGS.v9.Finalized;
export const makeTx = (id: string): FinalizedTx =>
  LedgerTransaction.fromBytes('v9', 'Finalized', new TextEncoder().encode(`${header}:${id}`));
export const idOf = (tx: FinalizedTx): string => new TextDecoder().decode(tx.serialize()).slice(header.length + 1);

export interface Knobs {
  /** throw during proving (nothing submitted) */
  proveFails?: boolean;
  /** what the midnightProvider does */
  submitMode?: 'ok' | 'lost-request' | 'lost-response';
  /** called right after the node accepted the tx, before submitTx returns (to SIGKILL the process) */
  afterAccept?: () => void;
  /** called inside submitTx before it reaches the node */
  beforeNode?: () => void;
}

let seq = 0;
export function fakeWorld(chain: FakeChain, knobs: Knobs = {}) {
  const midnightProvider = {
    supportedEras: ['v9'],
    async submitTx(tx: FinalizedTx) {
      knobs.beforeNode?.();
      if (knobs.submitMode === 'lost-request') throw new Error('fetch failed: ECONNRESET');
      const id = chain.submit(tx);
      knobs.afterAccept?.();
      if (knobs.submitMode === 'lost-response') throw new Error('fetch failed: socket hang up');
      return id;
    },
  };
  const publicDataProvider = {
    watchForTxData: (id: string, o?: { maxWaitMs?: number }) => chain.watch(id, o?.maxWaitMs),
  };
  const deps = {
    async createUnprovenCallTx(providers: any, o: any) {
      const s = await providers.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId);
      return { private: { nextPrivateState: { privateCounter: s.privateCounter + 1 }, unprovenTx: { n: ++seq } } };
    },
    async submitTxAsync(providers: any, o: any) {
      if (knobs.proveFails) throw new Error('proof server: 500');
      const tx = makeTx(`${process.pid.toString(16)}${Date.now().toString(16)}${(o.unprovenTx.n as number).toString(16)}`.padEnd(64, '0'));
      return providers.midnightProvider.submitTx(tx);
    },
    identifiersOf: (tx: FinalizedTx) => [idOf(tx)],
  };
  return { midnightProvider, publicDataProvider, deps };
}
