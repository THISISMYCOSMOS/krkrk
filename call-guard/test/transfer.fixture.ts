// For test/transfer.*.ts: a wallet behind the DApp connector (makeTransfer gives a finished transaction and sends nothing;
// submitTransaction hands one over and answers nothing), and a device with a journal of payments. Who got what is read off the chain.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import type { TransferOutput, TransferTools } from '../start/transfer.ts';
import { sameAccount } from '../start/account.ts';
import type { StartSession } from '../start/index.ts';
import type { Hooks, WorldIo } from './start.fixture.ts';
import { ACCOUNT, Device, Journal, edit, sdkOf, type Made, type More } from './deploy.fixture.ts';

export const NIGHT = '0'.repeat(64), HOUR = 3_600_000;
export const rejected = () => Object.assign(new Error('User rejected the request'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'User rejected' });
export const node196 = () => Object.assign(new Error('1010: Invalid Transaction: Custom error: 196'), { name: 'RpcError', code: 1010 });
/** One world of recipients: transaction id -> what it pays. A transaction pays when it is in a block, and once. */
export class Bank {
  io: WorldIo; txs = new Map<string, TransferOutput[]>(); constructor(io: WorldIo) { this.io = io; }
  got(recipient: string) { let n = 0n; for (const id of Object.keys(this.io.read().landed)) for (const o of this.txs.get(id) ?? []) if (o.recipient === recipient) n += o.value; return n; }
}
export interface Ways {
  /** The window of makeTransfer: refused, or it answers when this resolves. */ window?: 'refused' | Promise<unknown>;
  /** submitTransaction: Rejected (locked) without relaying, refused by the node, or relayed and no answer until this resolves. */ submit?: 'refused' | 'node' | 'relayed and refused' | Promise<unknown>;
  /** The account the wallet has now. */ account?: string;
  /** Runs when the bytes are handed over, before the wallet does anything. */ handing?: () => unknown;
  ttlMs?: number;
}
export class PayDevice extends Device {
  bank: Bank; pays: Journal; /** How often the wallet was asked to make a transaction, and every id it was handed. */ asked = 0; handed: string[] = [];
  constructor(bank: Bank, made: Made[] = [], from?: PayDevice) { super(bank.io, made, from); this.bank = bank; this.pays = new Journal(this.life, 'pays', from?.pays); if (from) { this.asked = from.asked; this.handed = from.handed; } }
  async died(): Promise<PayDevice> { const next = await super.died(), d = new PayDevice(this.bank, this.made, this); d.level = next.level; d.life = next.life; d.journal = next.journal; d.deploys = next.deploys; d.pays.life = next.life; return d; }
  wallet(ways: Ways) {
    const { life, bank } = this, io = bank.io;
    return {
      makeTransfer: async (outputs: TransferOutput[], o?: { payFees?: boolean }) => {
        assert.equal(o?.payFees, true); life.step('wallet asked'); this.asked++;
        if (ways.window === 'refused') throw rejected(); if (ways.window) await ways.window;
        life.live(); const id = randomBytes(32).toString('hex'); bank.txs.set(id, outputs.map((x) => ({ ...x })));
        return { tx: Buffer.from(JSON.stringify({ id, ttl: io.read().chainTime + (ways.ttlMs ?? HOUR), pays: outputs.map((x) => ({ ...x, value: String(x.value) })) })).toString('hex') };
      },
      submitTransaction: async (hex: string): Promise<void> => {
        const { id } = JSON.parse(Buffer.from(hex, 'hex').toString()); life.step('hand over'); this.handed.push(id); await ways.handing?.();
        if (ways.submit === 'refused') throw rejected(); if (ways.submit === 'node') throw node196();
        edit(io, (w) => { if (w.landed[id] === undefined) { if (w.landOnSubmit) w.landed[id] = Object.keys(w.landed).length + 1; else w.mempool[id] = true; } });
        life.step('answered'); if (ways.submit === 'relayed and refused') throw rejected(); if (ways.submit) await ways.submit;
      },
      getShieldedAddresses: async () => ({ shieldedCoinPublicKey: ways.account ?? ACCOUNT }),
    };
  }
  async pay(ways: Ways = {}, more: More & { hooks?: Hooks; tools?: Partial<TransferTools> } = {}): Promise<StartSession> {
    const { tools, hooks = {}, opts, timing, ...rest } = more, fake = sdkOf(this.io, hooks);
    return this.open(hooks, { transferJournal: this.pays, transferTools: { paidIn: async () => [1], sameAccount, ...tools }, sdk: fake as any, ...rest, opts: { wallet: this.wallet(ways) as any, ...opts },
      timing: { waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5, ...timing } });
  }
}
/** Everything the device has on disk, as text. */
export async function disk(d: PayDevice): Promise<string> {
  let all = ''; // the page may close the store under this, as in Device.died()
  for (let i = 0; ; i++) { try { all = ''; if (d.level.status !== 'open') await d.level.open(); for await (const [k, v] of d.level.iterator()) all += `${k}\n${v}\n`; break; } catch (e) { if (i > 20) throw e; await new Promise((r) => setTimeout(r, 2)); } }
  assert.ok(all.length > 100);
  for (const j of [d.journal, d.deploys, d.pays]) for (const e of (await j.list()).entries) all += JSON.stringify(e, (_k, v) => (typeof v === 'bigint' ? String(v) : v)) + '\n';
  return all;
}
