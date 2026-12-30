// For test/authority.*.ts: contracts whose maintenance key can be replaced, on the fake chain of test/start.fixture.ts. As the ledger does it: a
// replacement is signed by the key the contract has, for the counter it has, and is refused when either is another one by the time it lands.
import { randomBytes } from 'node:crypto';
import type { AuthorityNow, AuthorityTools } from '../start/authority.ts';
import type { WorldIo } from './start.fixture.ts';

export interface Key { tag: string; value: string }
export const drawKey = (): Key => ({ tag: 'schnorr', value: randomBytes(32).toString('hex') });
export const nameOf = (k: any) => { if (!k?.value) throw new Error('not a signing key'); return `pub ${k.value.slice(0, 32)}`; };

export class Contracts {
  /** others: whoever else maintains it (threshold: how many of them all have to sign, 1 without it). */ at = new Map<string, { key: string; counter: bigint; others?: string[]; threshold?: number }>(); io: WorldIo;
  /** Every replacement made, by transaction. applied: the order in which blocks took them. */
  made = new Map<string, { address: string; by: string; to: string; counter: bigint }>(); applied = new Set<string>(); failed = new Set<string>();
  constructor(io: WorldIo) { this.io = io; }
  /** What is in blocks by now takes effect. */
  now(address: string) {
    for (const id of Object.keys(this.io.read().landed)) {
      const m = this.made.get(id); if (!m || this.applied.has(id) || this.failed.has(id)) continue;
      const c = this.at.get(m.address)!;
      if (c.key === m.by && c.counter === m.counter && (c.threshold ?? 1) < 2) { c.key = m.to; delete c.others; c.counter++; this.applied.add(id); } else this.failed.add(id);
    }
    return this.at.get(address)!;
  }
  /** What a reader of it is told. */
  look(address: string): AuthorityNow { const c = this.now(address); return { keys: [c.key, ...(c.others ?? [])], threshold: c.threshold ?? 1, counter: c.counter }; }
  /** Another update by whoever has the key (a verifier key put in): the count goes on, the key stays. */
  other(address: string) { this.now(address).counter++; }
  /** sent: what midnight-js does once the wallet has answered: waits for the block (looked for a while, then for ever), and stores the key itself. */
  tools(o: { onBuild?: () => void; sent?: 'waits'; /** The indexer says nothing. */ silent?: () => boolean; prove?: () => Promise<void> | undefined } = {}): AuthorityTools {
    return {
      now: async (a) => { if (o.silent?.()) await new Promise(() => {}); if (this.io.read().offline) throw new Error('fetch failed'); return this.look(a); },
      nameOf: async (k) => nameOf(k), draw: async () => drawKey(),
      replace: async (p, _compiled, address, to, read) => {
        const by = await p.privateStateProvider.getSigningKey(address), c = (o.onBuild?.(), { ...this.now(address) }); read?.(this.look(address));
        const tx = { id: randomBytes(32).toString('hex'), ttl: this.io.read().chainTime + 600_000 }; this.made.set(tx.id, { address, by: nameOf(by), to: nameOf(to), counter: c.counter });
        await o.prove?.(); await p.midnightProvider.submitTx(await p.walletProvider.balanceTx(tx));
        for (let i = 0; this.io.read().landed[tx.id] === undefined; i++) { if (o.sent === 'waits' || i > 150) await new Promise(() => {}); await new Promise((r) => setTimeout(r, 2)); }
        this.now(address); if (this.failed.has(tx.id)) throw Object.assign(new Error('replace-authority failed'), { name: 'TxFailedError' });
        await p.privateStateProvider.setSigningKey(address, to);
      },
    };
  }
}
