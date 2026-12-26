// For test/together.*.ts: one person with backup: 'first', whose app pays (test/transfer.fixture.ts), does work in steps (test/steps.fixture.ts), deploys and
// replaces a key, all over one chain, one wallet and one place for the backups (test/backup-first.fixture.ts). Any of its devices can die before any one of its
// writes. What is asked every time is read off the chain; what an envelope is worth is asked by restoring it on a device that has nothing.
import assert from 'node:assert/strict';
import type { Recovery, StartSession } from '../start/index.ts';
import type { StepsOutcome } from '../start/steps.ts';
import type { TransferOutcome, TransferOutput } from '../start/transfer.ts';
import { sameAccount } from '../start/account.ts';
import { block, edit, memoryWorld, type More } from './deploy.fixture.ts';
import { Paper, Person, type Page } from './backup-first.fixture.ts';
import { rawVault, type Hooks } from './start.fixture.ts';
import { Auction, SPEC, STEPS, THREE, each, find, sdkFor } from './steps.fixture.ts';
import { Bank, NIGHT, PayDevice, type Ways } from './transfer.fixture.ts';

export const BOB = 'mn_addr_undeployed1bobbobbob', ORDER = 'order-7731', NAME = 'settle:77';
export const out = (value = 5n, recipient = BOB): TransferOutput => ({ kind: 'unshielded', type: NIGHT, value, recipient });
export const PLAIN = { contractAddress: SPEC.contractAddress, compiledContract: SPEC.compiledContract };

export interface Opened extends Page { rows: Recovery[]; /** Rows of payments and of steps, as "outcome code". */ told(): string[] }
export class Together {
  io = memoryWorld(); bank = new Bank(this.io); a = new Auction(this.io, false); p = new Person(this.io); d = new PayDevice(this.bank); ways: Ways = {}; hooks: Hooks = {}; paper: Paper | undefined; opts: Record<string, unknown> = {}; more: More = {};
  /** Every hand-over, with the envelope that was there at that moment, and how often it had been written by then. */ went: { what: 'payment' | 'call'; id: string; text: string; puts: number }[] = [];
  constructor(o: { later?: boolean; paper?: boolean } = {}) { if (o.later) this.later(); if (o.paper) this.paper = new Paper(); }
  later(on = true) { edit(this.io, (w) => { w.landOnSubmit = !on; }); }
  lands() { block(this.io); this.later(false); }
  get there() { return this.paper ? this.paper.text : this.p.files.at(-1) ?? this.p.shelf.text; }
  get puts() { return this.p.shelf.puts.filter((x) => x.ok).length; }
  bob() { return this.bank.got(BOB); }
  /** What is on chain or may still get there. */
  sent(ids: Iterable<string>) { const w = this.io.read(); return [...new Set(ids)].filter((id) => w.landed[id] !== undefined || w.mempool[id]).length; }
  async open(d = this.d, o: { store?: boolean; paper?: Paper | null; ways?: Ways; hooks?: Hooks; opts?: Record<string, unknown>; more?: More; windows?: Windows } = {}): Promise<Opened> {
    const rows: Recovery[] = [], hooks: Hooks = o.hooks ?? { ...this.hooks }, ways = o.ways ?? this.ways, paper = o.paper === null ? undefined : o.paper ?? this.paper, before = hooks.beforeSubmit, handing = ways.handing;
    hooks.beforeSubmit = () => { this.went.push({ what: 'call', id: d.life.handing, text: this.there, puts: this.puts }); before?.(); };
    const wallet = d.wallet({ get window() { return ways.window; }, get submit() { return ways.submit; }, get account() { return ways.account; }, get ttlMs() { return ways.ttlMs; }, handing: () => { this.went.push({ what: 'payment', id: d.handed.at(-1)!, text: this.there, puts: this.puts }); return handing?.(); } } as Ways);
    if (o.windows) { const make = wallet.makeTransfer; wallet.makeTransfer = async (...x) => { await o.windows!.ask('payment'); return make(...x); }; let on: Promise<void> | undefined; Object.defineProperty(hooks, 'balance', { get: () => { const was = on; on = was ? undefined : o.windows!.ask('balance'); return was ?? on; } }); } // (read twice for one window: is there one, and then its answer)
    const { timing, ...more } = { ...this.more, ...o.more }, onChange = (rs: Recovery[]) => { rows.push(...rs); };
    const s = await this.p.open(d, { hooks, ...(paper ? { paper } : {}), ...(o.store === undefined ? {} : { store: o.store }), opts: { wallet: wallet as any, onChange, ...this.opts, ...o.opts },
      more: { sdk: sdkFor(this.a, hooks) as any, find: find as any, transferJournal: d.pays, transferTools: { paidIn: async () => [1], sameAccount }, ...more, timing: { waitMs: 1_000, backupMs: 1_500, ...timing } } });
    return Object.assign(s, { rows, told: () => rows.splice(0).filter((r) => r.payment || r.steps).map((r) => `${r.outcome} ${r.advice.code}`) });
  }
  /** The same device after its page died. */
  async again(o: Parameters<Together['open']>[1] = {}): Promise<Opened> { this.d = await this.d.died(); return this.open(this.d, o); }
  /** Another device of this person, that has nothing but the code (and, where the app has no store, the file). */
  async other(code: string, o: Parameters<Together['open']>[1] & { text?: string } = {}): Promise<{ s: Opened; d: PayDevice; r: Awaited<ReturnType<StartSession['restoreBackup']>> }> {
    const { text = this.paper?.text, ...rest } = o, d = new PayDevice(this.bank), s = await this.open(d, { ...(this.paper ? { paper: new Paper() } : {}), ...rest }); return { s, d, r: await s.restoreBackup(text ?? null, code) };
  }
}
/** One window of the wallet at a time is all it can have (I171): counts them. */
export class Windows { open = 0; most = 0; order: string[] = []; async ask(who: string) { this.order.push(who); this.most = Math.max(this.most, ++this.open); await new Promise((r) => setTimeout(r, 25)); this.open--; } }
export const pay = (s: StartSession, paymentId = ORDER, outputs = [out()]) => s.transfer({ paymentId, outputs });
export const said = (r: TransferOutcome | StepsOutcome | { ok: boolean }): string => { const x = r as any; return x.ok ? 'ok' : `${x.step === undefined ? '' : `${x.step}: `}${x.status} ${x.advice.code}${x.sendAgain ? ' again' : ''}`; };
export const room = async (s: StartSession, o: { fresh?: boolean; plain?: boolean } = {}) => { const j = o.plain ? await s.join(PLAIN) : o.fresh ? await s.joinAsNew(SPEC, { votes: 0, secret: 's' }) : await s.join(SPEC); assert.ok(j.ok, `${(j as any).advice?.code} ${String((j as any).error)}`); if (!j.ok) throw 0; return j.contract; };
/** A record the start path keeps in the vault, wherever it is ('(payment)', '(steps)'). */
export const record = async (s: StartSession, id: string) => { for (const e of (await s.vault.list()).entries) if (e.privateStateId === id) { const x = await rawVault(s.vault).forContract(e.contractAddress).get(id); if (x) return x; } return null; };
export { Paper, PayDevice, SPEC, STEPS, THREE, block, each, edit };
