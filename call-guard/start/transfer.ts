// call-guard/start: a payment out of the person's wallet that is made once (INVARIANTS I183-I186). The connector's submitTransaction
// answers nothing (Promise<void>): when no answer comes and the person presses again, makeTransfer gives a SECOND transaction, and
// both can land. Two payments that look alike can both be meant, so the app names each one: paymentId.
//
// No second engine: a payment is one guarded call (createCallGuard, src/guard.ts) of a guard of its own, as a deployment is
// (start/deploy.ts): the order of its journal, the chain's verdict, a silent wallet, cancel(), tabs, accounts and networks are the
// rules every call has. What differs is only this file:
//   I183  the payment is one record in the vault: who gets what, and the transaction the wallet made for it, stored BEFORE it is handed
//         over. So it is encrypted, in every backup, and there on the device a backup is restored to;
//   I184  while that transaction can still land no other one is made: every press hands over the same bytes, whatever the wallet or the
//         node said to them. A new one is asked for only when the chain shows that the old one can never land;
//   I185  it is sent by a press only, never by itself: the person may have closed the page to stop it;
//   I186  a paymentId whose record has another recipient, token or amount is never sent. One that is paid stays paid, for good.
// Checked before it was built (test/devnet/transfer-check.ts): makeTransfer sends nothing by itself, every id read from its transaction
// is found on the indexer, and its ttl can be read (an hour, in Lace 2.5.3).
import { pressIn, type Waits } from './waits.ts';
import { elsewhereError } from './othertab.ts';
import { CallNotStoredError, createCallGuard, InvariantError, eraOf, keyOf, NotSentError, wasNotSent, type ChainReader, type GuardEvent, type JournalEntry, type JournalStore, type Liveness, type ScopeWhen, type Sdk, type SettleResult } from '../src/browser.ts';
import { H, type LockManagerLike, type Vault } from '../vault/index.ts';
import { otherTabDone, adviceForPayment, adviceForPaymentError, detailOf, minutesOf, paymentAdvice, statusOf, type Advice, type AdviceContext, type CallStatus } from './advice.ts';
import { accountText, sameAccount } from '../src/core/account.ts';
import { goingOn } from './again.ts';
import { again as reads, listAll } from '../src/core/again.ts';
import { isSince } from '../src/core/types.ts';
import { spellings } from '../src/core/request.ts';
import { forPerson, settledOf, type Closing } from './closing.ts';
import type { Recovery } from './index.ts';
import type { WalletTurn } from './wallet.ts';
import type { HandOver } from './nodesays.ts';

/** circuitId of a payment in its journal, and the id of its record in the vault. */
export const PAYMENT = '(payment)';

/** DesiredOutput of the DApp connector. type: the token (hex); value in its smallest unit; recipient: a bech32m address of that kind. */
export interface TransferOutput { kind: 'shielded' | 'unshielded'; type: string; value: bigint; recipient: string }
export interface TransferSpec {
  /** The app's own name for this payment (an order number): the same at every press of it, another one for another payment. */
  paymentId: string;
  outputs: readonly TransferOutput[];
}
/**
 * ok: the chain shows this payment. ok: false: `advice` is what to show; status 'already-done' (with txId): it was paid before, and
 * nothing was sent now. sendAgain: this same payment can be pressed again; it can never go out twice.
 */
export type TransferOutcome =
  | { ok: true; paymentId: string; txId: string }
  | { ok: false; paymentId: string; status: CallStatus; sendAgain: boolean; advice: Advice; error: unknown; txId?: string; /** As in CallOutcome: opens the app's backup screen. */ setUp?: () => void; /** As in CallOutcome (I244): "OK" beside the sentence, where there is one. */ acknowledge?: () => Promise<void> };

/** What is used of the DApp connector's ConnectedAPI. */
export interface TransferWallet {
  makeTransfer(outputs: TransferOutput[], options?: { payFees?: boolean }): Promise<{ tx: string }>;
  submitTransaction(tx: string): Promise<unknown>;
  getShieldedAddresses?(): Promise<{ shieldedCoinPublicKey: string }>;
}
/** What is read of the wallet's transaction beside Sdk.inspect (replaced in tests). */
export interface TransferTools {
  /** The segments that hold all of the payment, when each is applied whole or not at all; undefined: part of it is in the guaranteed part. */
  paidIn(finalized: any): Promise<number[] | undefined>;
  /** Two coin public keys, hex or bech32m. undefined: not to be told. */
  sameAccount(a: string, b: string): boolean | undefined;
}
export const transferTools: TransferTools = {
  async paidIn(finalized) {
    const tx = finalized.deserialize({ v9: (await import('@midnightntwrk/ledger-v9') as any).Transaction }), on: number[] = [];
    if (tx.guaranteedOffer || tx.fallibleOffer?.size) return undefined; // a shielded payment is there from the start, or beside another part
    for (const [id, x] of tx.intents ?? []) { if (x.guaranteedUnshieldedOffer) return undefined; if (x.fallibleUnshieldedOffer) on.push(id); }
    return on.length ? on : undefined;
  },
  sameAccount,
};

export interface TransferDeps {
  name: string; ctx: AdviceContext; vault: Vault; locks: LockManagerLike;
  /** The app's providers (the account's walletProvider). */
  providers: any;
  /** StartOptions.wallet. */
  wallet: TransferWallet | undefined;
  /** I199: which account the wallet has now (start/account.ts). */
  account: (when: ScopeWhen) => Promise<string>;
  /** I252, I253: what every hand-over goes through (start/nodesays.ts). */
  send: HandOver;
  /** I171: makeTransfer opens a window of the wallet too. */
  walletTurn?: WalletTurn;
  /** I161: may a new transaction be asked for? Throws when the backup is not ready: before the wallet opens a window for it. */
  ready?: () => Promise<void>;
  /** I162: the backup that holds the record of this payment is written, or it throws and nothing goes out. */
  hold?: (address: string, /** I691: pressIn() of its entry. */ press: string) => Promise<void>;
  chain: { chain: ChainReader } | { indexerUri: string };
  /** What became of a transaction that this device did not make (start/sides.ts). Throws when the chain cannot be read now. */
  fate: (e: JournalEntry) => Promise<'landed' | 'gone' | 'open'>;
  /** I791: in how many minutes the last of these can never land any more (start/sides.ts). */
  minutes: (es: readonly JournalEntry[]) => Promise<number>;
  /** The journal of payments; null: this environment gave none (StartEnvironment.journal without transferJournal). */
  journal: () => JournalStore | null;
  /** Whether that journal is there already (nothing is made for an app that never pays). */
  exists: () => Promise<boolean>;
  sdk?: Sdk; loadSdk: () => Promise<Sdk>; tools: TransferTools; liveness?: Liveness;
  timing: { waitMs?: number; stallMs?: number; pollMs?: number; ttlMarginMs?: number; watchMinMs?: number; refusedSettleMs?: number };
  /** Runs beside other calls, never beside a restore (start/backup.ts). */
  during: <T>(fn: () => Promise<T>) => Promise<T>;
  /** The payment is written down by now, and nothing has gone out (I91). */
  beforeHandOver: () => Promise<unknown>;
  /** I244: start/closing.ts. */
  end: Closing['end'];
  /** Rows for onChange. */
  onRows: (rows: Recovery[]) => void;
  /** What the guard of payments says while it works (I54: 'stalled', 'stall-over'). */
  onEvent: (e: GuardEvent) => void;
}

/** The record of a payment. going: the one transaction there is for it. done: the id it landed under. also (I404): those that other devices made for this very payment before any of them knew of the others; never sent from here. */
interface Payment { v: 1; paymentId?: string; outputs?: TransferOutput[]; at: string; going?: Sent; done?: string; also?: Sent[] }
interface Sent { id: string; tx: string; txIds: string[]; ttl: number; era: string; fallibleIn?: number[]; /** I751: JournalEntry.since of its entry: the height before the wallet made it. Absent (a record from before, a reader without heights): Payment.at stands for it. */ since?: number | string }
const sents = (p: Payment): Sent[] => [...(p.going ? [p.going] : []), ...(p.also ?? [])];
/**
 * Vault record 'payments', this device's own (no backup has it). gone: the ones that never landed, until the person was told (as I145). unsent: by
 * place, the transaction that was made here and is with nobody yet: written down before the payment's record names it, and taken out
 * as the very last thing before the wallet has it (I319). So what is in it was never handed over from here, whenever the page died.
 */
interface Gone { v: 1; gone: { address: string; id: string }[]; unsent?: Record<string, string>; /** I424: by the address of a payment, the transaction that this device gave to the wallet. */ sent?: Record<string, string> }
/** What the guard takes for the private state after a payment: that it is made. The payment itself is in the vault. */
const MADE = { v: 1, paid: true };
type No = Extract<TransferOutcome, { ok: false }>;
const named = (name: string, message: string) => Object.assign(new Error(`call-guard/start: ${message}`), { name });
const plain = (outputs: readonly TransferOutput[]): TransferOutput[] => outputs.map((o) => ({ kind: o.kind, type: o.type.toLowerCase().replace(/^0x/, ''), value: o.value, recipient: o.recipient.trim() }));
/** The same recipients, tokens and amounts, in whatever order. */
const same = (a: readonly TransferOutput[], b: readonly TransferOutput[]) => H(plain(a).map(H).sort()) === H(plain(b).map(H).sort());
/** I399: does `all` have everything that `part` has? The payment that is made there is made here by the same transaction; the one under way there made it here, or is under way here too. */
const covers = (all: Payment | null, part: Payment | null): boolean => all?.v === 1 && part?.v === 1 && (part.done !== undefined ? all.done === part.done : all.done !== undefined ? !sents(part).length || sents(part).some((g) => g.txIds.includes(all.done!)) : sents(part).every((g) => g.txIds.every((t) => sents(all).some((x) => x.txIds.includes(t)))));
const bytesOf = (hex: string) => Uint8Array.from(hex.match(/../g)!, (x) => parseInt(x, 16));

export function createTransfers(d: TransferDeps) {
  const { vault, ctx } = d;
  /** Names the payment on every device of this account (a backup has to be known by it), and does not show its number. */
  const placeOf = async (paymentId: string): Promise<string> => {
    const [first, ...before] = spellings(paymentId).map((n) => H(['call-guard payment', accountText(vault.scope), n])); if (!before.length) return first;
    // I540: one name in either Unicode form is one payment. A record from before that is where it was: one that is paid counts first, then the newest way to write it
    const all = [first, ...before], had = await Promise.all(all.map(read)); return all[had.findIndex((p) => p?.done !== undefined)] ?? all[had.findIndex((p) => p !== null)] ?? first;
  };
  const keyAt = (address: string) => keyOf(address, PAYMENT, vault.scope);
  const read = async (address: string): Promise<Payment | null> => { const x: any = await vault.forContract(address).get(PAYMENT); return x?.v === 1 ? x : null; };
  /** Payments a press of this page is making now, by slot: that press says how they end. */
  const making = new Set<string>();
  /** By finalized transaction: its bytes as the wallet gave them, the id this device knows it by, and what is to be done right before the wallet has it. */
  const given = new WeakMap<object, { hex: string; id: string; goes: Made['goes'] }>();
  let stopped = false, waiting: Recovery[] = [];
  const told = new Set<string>();

  // ---- the guard
  type Made = { outputs: TransferOutput[]; on: Payment | null; last: (finalized: object) => Promise<void>; goes: () => Promise<void> };
  const stateOf = (address: string) => ({
    get: async () => ((await read(address))?.done !== undefined ? MADE : null),
    /** The chain shows it. The bytes are not needed any more; who got what stays (I186). */
    set: async () => { await vault.update<Payment>(address, PAYMENT, (p) => {
      if (p?.done !== undefined) return p;
      const { going, also: _also, ...rest } = p ?? { v: 1 as const, at: '' }; // (the vault was cleared and the journal was not: paid all the same)
      return { ...rest, done: going?.txIds[0] ?? '' };
    }); },
  });
  const sdkOf = (s: Sdk): Sdk => ({
    ...(s.era !== undefined ? { era: s.era } : {}),
    createUnprovenCallTx: async (_p, o) => o.made,
    // the wallet makes and proves all of it: that is this call's "balancing" (I54). No txBytes / fromBytes: the guard never sends one by itself (I185)
    submitTxAsync: async (p: any, { unprovenTx }: any) => { const f = await p.walletProvider.balanceTx({ ...(unprovenTx as Made), sdk: s }); await (unprovenTx as Made).last(f); return p.midnightProvider.submitTx(f); },
    inspect: (f) => ({ ...s.inspect(f), fallibleIn: segments.get(f) }),
  });
  const segments = new WeakMap<object, number[] | undefined>();
  const payer = {
    getCoinPublicKey: () => d.providers.walletProvider.getCoinPublicKey(),
    async balanceTx({ outputs, on, goes, sdk }: Made & { sdk: Sdk }) {
      if (!sdk.fromBytes) throw named('InvalidArgumentError', 'this midnight-js cannot read a transaction from its bytes; not sent');
      const hex = on ? on.going!.tx : String((await d.wallet!.makeTransfer(outputs.map((o) => ({ ...o })), { payFees: true }))?.tx).toLowerCase().replace(/^0x/, '');
      if (!/^(?:[0-9a-f]{2})+$/.test(hex)) throw named('InvalidArgumentError', 'the wallet gave no transaction for this payment; not sent');
      const f = await sdk.fromBytes(bytesOf(hex), on?.going!.era ?? sdk.era ?? 'v9'), info = sdk.inspect(f);
      if (!info.txIds.length || !Number.isFinite(info.ttl)) throw new Error('call-guard/start: the transaction of this payment names no id or no TTL, so the chain could never tell whether it is made; not sent');
      segments.set(f, on ? on.going!.fallibleIn : await d.tools.paidIn(f)); given.set(f, { hex, id: info.txIds[0], goes });
      return f;
    },
  };
  const sender = { async submitTx(f: object) { const x = given.get(f)!; await x.goes(); await d.send(() => d.wallet!.submitTransaction(x.hex), () => x.hex); return x.id; } };
  let seen: ReturnType<typeof goingOn> | undefined, made: ReturnType<typeof createCallGuard> | undefined, watch: ReturnType<ReturnType<typeof createCallGuard>['watch']> | undefined;
  function guardOf(store: JournalStore) {
    const t = d.timing, journal = (seen ??= goingOn(store)).journal;
    return made ??= createCallGuard({ ...d.providers, walletProvider: payer, midnightProvider: sender, privateStateProvider: { forContract: stateOf, checkNetwork: () => vault.checkNetwork() } }, {
      journal, ...d.chain, holdUntold: true, nodeRefusalTold: true, scope: vault.scope, scopeNow: d.account, onEvent: d.onEvent, ...(t.stallMs !== undefined ? { stallMs: t.stallMs } : {}),
      ...(d.sdk ? { sdk: sdkOf(d.sdk) } : { loadSdk: async () => sdkOf(await d.loadSdk()) }), ...(d.liveness ? { liveness: d.liveness } : {}), ...(d.walletTurn ? { walletTurn: d.walletTurn } : {}), beforeHandOver: held, onlyBalances: true,
      ...(t.waitMs !== undefined ? { waitMs: t.waitMs } : {}), ...(t.pollMs !== undefined ? { pollMs: t.pollMs } : {}),
      ...(t.ttlMarginMs !== undefined ? { ttlMarginMs: t.ttlMarginMs } : {}), ...(t.refusedSettleMs !== undefined ? { refusedSettleMs: t.refusedSettleMs } : {}),
    });
  }
  /** Right before the bytes go. What this device gave the wallet before waits for no backup: the envelope of its first time held it. One that came with a backup passes the gate of any press here (I424). */
  const held = async (e: JournalEntry): Promise<void> => { const { id, contractAddress: address } = e; const k = await own(); if (k?.unsent?.[address] === id || k?.sent?.[address] !== id) await d.hold?.(address, pressIn(e)); };
  /** The guard, when there can be a payment to settle on this device; else null. */
  const known = async () => { const j = made || await d.exists() ? d.journal() : null; return j ? guardOf(j) : null; };
  async function reconcile(g: ReturnType<typeof guardOf>): Promise<SettleResult[]> {
    try { return await g.reconcile({ deadlineMs: 20_000 }); }
    catch (error) { if (!(error instanceof InvariantError) || !Array.isArray(error.results)) throw error; return error.results as SettleResult[]; }
  }
  const entryOf = (address: string, p: Payment, x: Sent) => ({ key: keyAt(address), id: x.id, contractAddress: address, privateStateId: PAYMENT, circuitId: PAYMENT, phase: 'submitted', txIds: x.txIds, ttl: new Date(x.ttl).toISOString(), era: x.era, ...(x.fallibleIn ? { fallibleIn: x.fallibleIn } : {}), ...(isSince(x.since) ? { since: x.since } : {}), createdAt: p.at, updatedAt: p.at }) as unknown as JournalEntry;
  /** The record's transaction as an open entry of this device's journal, if it is not one: it came with a backup, or the page died right after the record was written. */
  const enter = async (g: ReturnType<typeof guardOf>, address: string, p: Payment) => {
    const { id, txIds, ttl, era, fallibleIn, since } = p.going!;
    await g.open({ phase: 'submitted', id, contractAddress: address, privateStateId: PAYMENT, circuitId: PAYMENT, args: [], txIds, ttl, era, ...(fallibleIn ? { fallibleIn } : {}), nextPrivateState: MADE, prevPrivateState: null, createdAt: p.at, ...(isSince(since) ? { since } : {}) });
  };

  // ---- what a person is told of payments nobody waits for
  const name = (r: Recovery) => `${r.key} ${r.pressedAt} ${r.outcome} ${r.advice.code}`; // (not the words: a time can be in them, I791)
  const own = (fn?: (k: Gone) => Gone | undefined) => vault.record<Gone>('payments', fn && ((k) => fn(k ?? { v: 1, gone: [] })));
  /** I336: what could not be written down is kept here and goes with the next look: the journal has let go of the entry by then, so nothing else would ever say it. */
  let owed: ((x: Gone['gone']) => Gone['gone'])[] = [];
  const news = async (fn?: (x: Gone['gone']) => Gone['gone']): Promise<Gone['gone']> => {
    if (fn) owed.push(fn); const due = [...owed], all = (l: Gone['gone']) => due.reduce((x, f) => f(x), l);
    try { const k = await reads(() => own(due.length ? (k) => { const next = all(k.gone); return next === k.gone ? undefined : { ...k, gone: next.slice(-20) }; } : undefined)); owed = owed.filter((f) => !due.includes(f)); return k?.gone ?? []; } catch { return all([]); }
  };
  const unsentAt = async (address: string) => (await own())?.unsent?.[address];
  /** With an id: this one is made and with nobody. Without: it goes now. */
  /** I424: this device gives it to the wallet now; of the payments before, only those that are still in the journal are kept in mind. */
  const wentHere = async (address: string, id: string) => { const there = new Set((await d.journal()!.list()).entries.map((e) => e.contractAddress)); return own((k) => { const { [address]: _, ...others } = k.unsent ?? {}; return { ...k, unsent: others, sent: { ...Object.fromEntries(Object.entries(k.sent ?? {}).filter(([a]) => there.has(a))), [address]: id } }; }); };
  const unsent = (address: string, id?: string) => own((k) => { if (k.unsent?.[address] === id) return undefined; const { [address]: _, ...others } = k.unsent ?? {}; return { ...k, unsent: { ...others, ...(id === undefined ? {} : { [address]: id }) } }; });
  /** One press at a time for each payment, in all tabs. */
  const alone = <T>(key: string, fn: (lock: unknown) => Promise<T>): Promise<T> => d.locks.request(`call-guard-start:${d.name}:payment:${key}`, { mode: 'exclusive', ifAvailable: true }, fn);
  const forget = (address: string) => news((l) => (l.some((x) => x.address === address) ? l.filter((x) => x.address !== address) : l));
  function row(key: string, p: Payment | null, r: Pick<SettleResult, 'outcome' | 'detail' | 'reason'>, said: { advice: Advice; sendAgain: boolean }, acknowledge?: () => Promise<void>): Recovery {
    return { key, outcome: r.outcome, detail: r.detail, ...(r.reason !== undefined ? { reason: r.reason } : {}), ...said, ...(p?.at ? { pressedAt: p.at } : {}), payment: { ...(p?.paymentId !== undefined ? { paymentId: p.paymentId } : {}), ...(p?.done ? { txId: p.done } : {}) }, ...(acknowledge ? { acknowledge } : {}) };
  }
  /** I746: the transaction of this device can never land, and one that another device made for the same payment still can, or did: then nobody is told to pay again. Not to be asked now: it may. null: none can. */
  const besideOpen = async (address: string, p: Payment | null): Promise<{ advice: Advice; sendAgain: boolean } | null> => {
    const open: JournalEntry[] = []; let other = false; for (const x of p?.also ?? []) { const e = entryOf(address, p!, x), fate = await d.fate(e).catch(() => null); if (fate === 'open') open.push(e); else if (fate !== 'gone') other = true; }
    // I791: while it can still land a press sends nothing, so the row names the time from which it does (on the chain already, or not to be asked now: a press at any time says more)
    return other ? { advice: paymentAdvice('checking', ctx, 'payElsewhereRow'), sendAgain: true } : open.length ? { advice: paymentAdvice('checking', ctx, 'payElsewhereRowAt', await d.minutes(open)), sendAgain: true } : null;
  };
  async function view(rs: SettleResult[]): Promise<Recovery[]> {
    const out: Recovery[] = [], here = new Set<string>();
    for (const r of rs) {
      if (making.has(r.key) || r.outcome === 'busy') continue; // a press, here or in another tab, is on it
      const e = r.entry; let unread = false; const p = e ? await read(e.contractAddress).catch(() => { unread = true; return null; }) : null;
      if (r.outcome === 'dropped') {
        if (!e || (!unread && p?.going?.id !== e.id) || e.phase === 'reserved' || e.phase === 'built') continue; // nothing of it was ever handed over: its press said so, or died before the wallet's answer was kept
        here.add(e.contractAddress); await news((l) => (l.some((x) => x.id === e.id) ? l : [...l, { address: e.contractAddress, id: e.id }]));
      }
      // I319: the page died between writing down that it goes and giving it to the wallet, and the chain was asked: not "checking" until its TTL. The next press takes the same transaction up
      const k = r.outcome === 'pending' && e ? await own().catch(() => false as const) : false, never = !!k && k.unsent?.[e!.contractAddress] === e!.id && await alone(r.key, async (lock) => !!lock);
      out.push(row(r.key, p, r, (e && (r.outcome === 'dropped' || (r.outcome === 'pending' && r.reason !== 'invariant')) ? await besideOpen(e.contractAddress, p) : null) ?? (r.outcome === 'dropped' ? adviceForPayment({ outcome: 'dropped' }, ctx) : adviceForPayment(never ? { outcome: 'pending', unsent: true } : { ...detailOf(r), outcome: r.outcome, ...(e?.scope !== undefined ? { scope: e.scope } : {}), ...(k !== false && k?.sent?.[e!.contractAddress] !== e!.id ? { carried: true } : {}), minutes: minutesOf(r) }, ctx)),
        r.outcome === 'stored' && r.journal !== 'removed' && e ? () => tell(r.key, e.id) : r.outcome === 'dropped' && e ? async () => { await forget(e.contractAddress); } : e && forPerson(r) ? ends(r.key, e.id) : undefined));
    }
    for (const x of await news()) {
      if (here.has(x.address) || making.has(keyAt(x.address))) continue;
      let unread = false; const p = await read(x.address).catch(() => { unread = true; return null; }); if (!unread && p?.going?.id !== x.id) { // (I332: one that cannot be read now is still news)
        await forget(x.address); continue; }
      out.push(row(keyAt(x.address), p, { outcome: 'dropped', detail: 'this payment never landed' }, await besideOpen(x.address, p) ?? adviceForPayment({ outcome: 'dropped' }, ctx), async () => { await forget(x.address); }));
    }
    waiting = out.filter((r) => r.outcome === 'pending' || r.outcome === 'offline');
    return out;
  }
  /** I244: it landed in part, and the person has seen that. Its record stays: this payment is never sent again, whatever is pressed. */
  const ends = (key: string, id: string) => d.end(() => ({ journal: seen!.journal, settle: () => reconcile(made!), resolve: made!.resolve, discard: made!.discard, made: () => undefined }), { key, id });
  /** The person knows. Not cleared (held by another tab): shown again. The payment is known as paid in any case. */
  const tell = async (key: string, id: string) => { try { await made!.acknowledge(key, { id }); } catch { /* as above */ } };
  function look(): void {
    if (watch || stopped || !made) return;
    watch = made.watch({ onChange: (rs) => void view(rs).then(say, () => {}), ...(d.timing.watchMinMs !== undefined ? { minMs: d.timing.watchMinMs } : {}) });
  }
  function say(rows: Recovery[]): void {
    const now = rows.filter((r) => !waiting.includes(r) && !told.has(name(r))); for (const r of now) told.add(name(r));
    if (!stopped) d.onRows(now); // (the ones still open go out with it: waiting)
  }
  /** Looks at the chain for every payment that is open: [] on a device that never paid. */
  async function settleAll(): Promise<Recovery[]> {
    const g = await known(); if (!g) return [];
    const rows = await view(await reconcile(g)); look(); if (waiting.length) void watch?.check({ tell: true }); // I890: these go out with every onChange until this watch says that they are over
    return rows;
  }

  // ---- transfer()
  async function run(spec: { paymentId: string; outputs: TransferOutput[] }, journal: JournalStore, address: string, pressedAt: string, w?: Waits): Promise<TransferOutcome> {
    const { paymentId, outputs } = spec, key = keyAt(address), g = guardOf(journal);
    const no = (r: { advice: Advice; sendAgain: boolean }, error: unknown, txId?: string, its?: SettleResult): No => ({ ok: false, paymentId, status: statusOf(r.advice.code), ...r, error, ...(txId ? { txId } : {}), ...(its?.entry && forPerson(its) ? { acknowledge: ends(its.key, its.entry.id) } : {}) }); // I471
    const paid = (p: Payment): No => ({ ...no({ advice: paymentAdvice('saved', ctx, 'payAlready'), sendAgain: false }, named('PaidBeforeError', `the payment with this paymentId is on chain already (${p.done}); this one was not sent`), p.done), status: 'already-done' });
    /** Its record, when it is a record of these outputs (I186). */
    const fits = (p: Payment | null) => !p?.outputs || same(p.outputs, outputs), here = async () => {
      const p = await read(address); if (fits(p)) return p;
      throw named('PaymentMismatchError', 'this paymentId was used before with another recipient, token or amount; not sent. Give each payment a paymentId of its own');
    };
    const or = <T>(p: T | Promise<T>): Promise<T> => (w ? w.or(p) : Promise.resolve(p)); // I343
    let ended: unknown, over = false, onward = false /* it goes on with one that may have gone before */, going: Promise<void> | undefined; // ended: what last() or goes() threw, as thrown
    try {
      await vault.checkNetwork();
      let was = await here();
      look();
      if (was?.going) { try { await enter(g, address, was); } catch (error) { was = await here(); if (was?.done === undefined) throw error; } }
      const mine = async () => (await reconcile(g)).find((r) => r.key === key), before = await mine(); was = await here();
      if (was?.done !== undefined) { if (before?.entry && before.journal !== 'removed') await tell(key, before.entry.id); return paid(was); }
      // I404: another device made a transaction of its own for this payment: while that one can land, nothing goes from here, neither the one of this device again nor a new one
      if (was?.also?.length) {
        const fates = await Promise.all(was.also.map(async (x) => ({ x, fate: await d.fate(entryOf(address, was!, x)) }))), there = fates.find((f) => f.fate === 'landed'), open = fates.filter((f) => f.fate === 'open').map((f) => f.x);
        was = await vault.update<Payment>(address, PAYMENT, (p) => { if (!p || H(p) !== H(was)) throw new NotSentError('call-guard/start: the record of this payment changed; not sent'); const { also: _also, going, ...rest } = p; return there ? { ...rest, done: there.x.txIds[0] } : { ...rest, ...(going ? { going } : {}), ...(open.length ? { also: open } : {}) }; }).then(() => here());
        if (was?.done !== undefined) return paid(was);
        if (was?.also?.length) return no({ advice: paymentAdvice('previous-call-open', ctx, 'payElsewhere', await d.minutes(was.also.map((x) => entryOf(address, was!, x)))), sendAgain: false }, named('PaymentOpenError', 'two devices each made this payment, and either transaction can still land; nothing was sent'));
      }
      // I184: only a transaction the chain shows can never land makes room for another one
      const open = before !== undefined && before.outcome !== 'dropped';
      if (open && (before.outcome !== 'pending' || before.reason === 'invariant' || !was?.going)) {
        const said = adviceForPayment({ ...detailOf(before), outcome: before.outcome, ...(before.entry?.scope !== undefined ? { scope: before.entry.scope } : {}) }, ctx);
        return no({ ...said, sendAgain: before.outcome === 'offline' && said.advice.code === 'offline' }, named('PaymentOpenError', `whether this payment landed cannot be told now (${before.outcome}${before.reason ? `, ${before.reason}` : ''}); nothing was sent`), undefined, before);
      }
      if (was?.going && before === undefined) return no({ advice: paymentAdvice('previous-call-open', ctx, 'payOpen'), sendAgain: false }, named('PaymentOpenError', 'the journal does not hold the transaction of this payment; nothing was sent'));
      const on = open ? was : null; onward = open; if (on) seen!.goOn((await seen!.journal.get(key))!, true); else await or(d.ready?.());

      /** Right before the bytes are journaled and handed over: the record of what goes. */
      const last = async (f: object) => {
        await d.account('hand-over'); // (the guard looks once more, after its record is in the backup)
        const entry = await seen!.journal.get(key), info = made! && given.get(f)!; if (!entry) throw new NotSentError('call-guard/start: the entry of this payment is gone; not sent');
        if (!on) await unsent(address, entry.id);
        await vault.update<Payment>(address, PAYMENT, (p) => {
          // cancelled meanwhile, or another device's record came in: that one counts (I183: only what is written here is handed over)
          if (over || H(p) !== H(was)) throw new NotSentError('call-guard/start: this press has ended, or the record of this payment changed; not sent');
          return on ? p! : { v: 1, paymentId, outputs, at: pressedAt /* I372 */, going: { id: entry.id, tx: info.hex, ...facts.get(f)!, ...(isSince(entry.since) ? { since: entry.since } : {}) } };
        });
      };
      /** The very last thing before the wallet has it. Not written: it does not go, or the next start would say that it never went (and another device's record would count, yields()). */
      const goes = () => going = (async () => { try { await d.beforeHandOver(); await wentHere(address, (await seen!.journal.get(key))!.id); } catch (e) { throw ended = new NotSentError('call-guard/start: that this payment goes could not be written down; not sent', { cause: e }); } })();
      const facts = new WeakMap<object, { txIds: string[]; ttl: number; era: string; fallibleIn?: number[] }>();
      const sdk = d.sdk ?? await or(d.loadSdk());
      const note = (f: object) => { const i = sdk.inspect(f), at = segments.get(f); facts.set(f, { txIds: i.txIds.map((x) => x.toLowerCase().replace(/^0x/, '')), ttl: i.ttl!, era: eraOf({ era: sdk.era } as any), ...(at ? { fallibleIn: at } : {}) }); };
      const r = await g.callTx({ contractAddress: address, privateStateId: PAYMENT, circuitId: PAYMENT, args: [], ...(w ? { waits: w } : {}), made: { public: {}, private: { result: undefined, nextPrivateState: MADE, unprovenTx: { outputs, on, last: async (f: object) => { try { note(f); await last(f); } catch (e) { ended = e; throw e; } }, goes } satisfies Made } } });
      await forget(address);
      return { ok: true, paymentId, txId: String((r as any).txId) };
    } catch (error) {
      const now = await read(address).catch(() => null); if (now?.done !== undefined && fits(now)) return paid(now); // another tab, or the watch, saw it land meanwhile
      // (last() runs before anything is handed over: what it threw means that nothing went, whatever it is)
      const e = ended !== undefined ? (wasNotSent(ended) ? ended : new NotSentError(String((ended as Error | undefined)?.message ?? ended), { cause: ended })) : (error instanceof CallNotStoredError || wasNotSent(error) ? error : made && (await seen!.journal.get(key).catch(() => going !== undefined || onward /* I574: not read is not "it is not there": it may have gone */)) ? error : new NotSentError(String((error as Error | undefined)?.message ?? error), { cause: error }));
      return no(adviceForPaymentError(e, ctx), error, undefined, settledOf(e));
    } finally {
      over = true; await going?.catch(() => {}); // (this press has its lock until the wallet has it, or never gets it: I319)
      // made, and with nobody: no entry says that it is on its way. The record keeps it: the next press takes it up, without another window of the wallet
      const p = await read(address).catch(() => null); if (p?.going && await unsentAt(address).catch(() => undefined) === p.going.id) await journal.remove(key, p.going.id).catch(() => {});
    }
  }

  /** Throws: a mistake of the app, for the developer. */
  function check(spec: TransferSpec): void {
    if (!d.wallet || typeof d.wallet.makeTransfer !== 'function' || typeof d.wallet.submitTransaction !== 'function') throw new Error('call-guard/start: transfer() needs startCallGuard({ wallet }): the connected API of the wallet (await window.midnight.<wallet>.connect(networkId))');
    if (!spec || typeof spec.paymentId !== 'string' || !spec.paymentId.trim()) throw new Error('call-guard/start: transfer({ paymentId, outputs }): paymentId is your own name for this payment (an order number), the same at every press of it');
    if ('payFees' in spec && spec.payFees !== undefined && spec.payFees !== true) throw new Error('call-guard/start: transfer({ payFees }): the wallet that pays also pays the fee, always; a payment whose fee somebody else pays is not made here. Nothing was sent'); // I564
    if (!Array.isArray(spec.outputs) || !spec.outputs.length || spec.outputs.some((o: any) => !o || (o.kind !== 'shielded' && o.kind !== 'unshielded') || typeof o.type !== 'string' || typeof o.value !== 'bigint' || o.value <= 0n || typeof o.recipient !== 'string' || !o.recipient.trim())) throw new Error("call-guard/start: transfer({ outputs }): a list of { kind: 'shielded' | 'unshielded', type, value (a bigint above 0), recipient }");
  }

  return {
    check,
    /** There is a record of this payment here: it may be under way, or paid. (Or it was only made: then hold() stops it.) */
    begun: async (paymentId: string): Promise<boolean> => (await read(await placeOf(paymentId))) !== null,
    /** Two devices each have a record of this payment (I399). keeps: the other one's brings nothing. yields: the one here has nothing more than the other one, or is of a payment that never went: the other one counts. */
    /** I404: each of the two has a transaction of its own under way for this one payment. There is nothing for a person to choose: the record here takes the other one in. false: it is not so. */
    both: async (address: string, here: unknown, there: unknown): Promise<boolean> => {
      const b = there as Payment | null, fits = (a: Payment | null): boolean => a?.v === 1 && b?.v === 1 && a.done === undefined && b.done === undefined && !!a.going && !!b.going && !!a.outputs && !!b.outputs && same(a.outputs, b.outputs); if (!fits(here as Payment | null)) return false;
      const more = (p: Payment) => sents(b!).filter((x) => !sents(p).some((y) => x.txIds.every((t) => y.txIds.includes(t)))); let now: Payment | null = null, put = false;
      await vault.update<Payment>(address, PAYMENT, (p) => { now = p; put = fits(p); return put ? { ...p!, also: [...(p!.also ?? []), ...more(p!)] } : p!; }); return put || covers(now, b); // (I700: of the record as it is by now, as in start/steps.ts)
    },
    keeps: (here: unknown, there: unknown): boolean => covers(here as Payment | null, there as Payment | null),
    yields: async (address: string, here: unknown, there: unknown): Promise<boolean> => { const p = here as Payment | null; return (covers(there as Payment | null, p) && !covers(p, there as Payment | null)) || (p?.v === 1 && p.done === undefined && p.going !== undefined && await unsentAt(address) === p.going.id); },
    async transfer(spec: TransferSpec, w?: Waits): Promise<TransferOutcome> {
      check(spec);
      const { paymentId } = spec, outputs = plain(spec.outputs), pressedAt = new Date().toISOString();
      const stop = (r: { advice: Advice; sendAgain: boolean }, error: unknown): No => ({ ok: false, paymentId, status: statusOf(r.advice.code), ...r, error });
      let key = '', mine = false;
      try {
        const journal = d.journal();
        if (!journal) throw named('InvalidArgumentError', 'StartEnvironment.journal was given without transferJournal, so a payment could not be recorded; not sent');
        return await d.during(async () => { const address = await placeOf(paymentId); key = keyAt(address); mine = !making.has(key); return alone(key, async (lock) => {
          if (!lock) return stop({ advice: paymentAdvice('previous-call-open', ctx, 'payOpen'), sendAgain: false }, elsewhereError('this payment is being made right now (this page or another tab); this press sent nothing', 'PaymentOpenError'));
          making.add(key); waiting = waiting.filter((r) => r.key !== key);
          return run({ paymentId, outputs }, journal, address, pressedAt, w);
        }); });
      } catch (error) { return stop(adviceForPaymentError(new NotSentError(String((error as Error | undefined)?.message ?? error), { cause: error }), ctx), error); }
      finally {
        if (mine && making.delete(key)) { seen?.over(key); void settleAll().then((rows) => { if (rows.length) say(rows); }, () => {}); } // its row, if it is still open: onChange has it from now on
      }
    },
    settleAll, look,
    /** I352: as in start/steps.ts. */
    elsewhere: (paymentId: string) => { const place = placeOf(paymentId); place.catch(() => {}); return {
      first: async () => d.locks.request(`call-guard-start:${d.name}:payment:${keyAt(await place)}`, { mode: 'shared' }, () => {}),
      row: async (): Promise<Recovery | null> => {
        const address = await place, key = keyAt(address);
        const j = d.journal(); if (j) await listAll(j); /* (I334: thrown when it cannot be read now, and asked again) */ const rows = await settleAll(), its = rows.find((r) => r.key === key); if (its) return its; const left = !!j && (await listAll(j)).entries.some((e) => e.key === key), p = await read(address); // (in this order: whoever settles it writes the record first)
        if (p?.done !== undefined) return row(key, p, { outcome: 'stored', detail: 'another tab made this payment' }, { advice: paymentAdvice('saved', ctx, 'payAlready'), sendAgain: false });
        if (left) return null; // I811: another tab is settling it at this very moment, and it may have landed: asked again, as steps are
        return { ...row(key, p, { outcome: 'busy', detail: 'the other tab is through with this payment, and it did not go; what was pressed here did nothing' }, { advice: otherTabDone(ctx, false), sendAgain: true }), payment: { paymentId } };
      },
    }; },
    /** After a restore: the payments that were under way on the device the file was made on are looked at here from now on. */
    async carried(): Promise<Recovery[]> {
      const ps: { address: string; p: Payment }[] = [];
      for (const e of (await vault.list()).entries) if (e.privateStateId === PAYMENT) { const p = await read(e.contractAddress); if (p?.going && await unsentAt(e.contractAddress) !== p.going.id) ps.push({ address: e.contractAddress, p }); }
      const journal = ps.length ? d.journal() : null; if (!journal) return [];
      const g = guardOf(journal);
      for (const { address, p } of ps) await enter(g, address, p).catch(() => {}); // not now (the network is away): the next press does it
      return settleAll();
    },
    /** The rows of payments that are not settled, for every onChange until they are. */
    waiting: () => (stopped ? [] : waiting),
    /** `recovered` was read: these are not told a second time by onChange. */
    heard: (rows: readonly Recovery[]) => { for (const r of rows) if (r.payment) told.add(name(r)); },
    get guard() { return made; },
    stop() { stopped = true; watch?.stop(); },
  };
}
