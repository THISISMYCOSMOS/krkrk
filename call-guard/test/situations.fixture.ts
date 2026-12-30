// For test/situations*.unit.ts (docs/COMPLETION-CRITERIA-V7.md, criterion 13): one world in which every thing a person can press on the start path meets
// every situation. It is the world of test/together.fixture.ts with the second place of the values (I80), a wallet that can do whatever a wallet did to us
// so far, a chain that can lie, and a counter of how often the situation really occurred. What a request did is read off the chain, by what it says it is.
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { randomBytes } from 'node:crypto';
import { setMaxListeners } from 'node:events';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { EraMismatchError } from '@midnightntwrk/midnight-js-contracts';
import { UnknownLedgerEraError } from '@midnightntwrk/midnight-js-protocol';
import { ProviderEraUnsupportedError } from '@midnightntwrk/midnight-js-types';
import { TagParseError } from '@midnightntwrk/midnight-js-utils';
import { IndexerSchemaError } from '../src/chain/schema.ts';
import { ShieldedCoinPublicKey } from '@midnightntwrk/wallet-sdk-address-format';
import { ADVICE_CODES, SAY, textOf } from '../start/advice.ts';
import { memoryCopies } from '../start/copies.ts';
import { PAYMENT } from '../start/transfer.ts';
import type { Joined } from '../start/index.ts';
import type { CopyStore } from '../vault/index.ts';
import { Contracts, nameOf } from './authority.fixture.ts';
import { ACCOUNT, SPEC as DEPLOY, block, buildDeploy, chainOf, edit, expire, held, sdkOf, statuses, type Life, type Made } from './deploy.fixture.ts';
import { until, wait } from './backup-first.fixture.ts';
import { bare as bareText, GENESIS, rawVault, type Hooks } from './start.fixture.ts';
import { find } from './steps.fixture.ts';
import { HOUR, rejected } from './transfer.fixture.ts';
import { PayDevice, SPEC, Together, pay, record, type Opened } from './together.fixture.ts';

export { pay, rawVault, ACCOUNT, GENESIS, HOUR, PAYMENT, PayDevice, SPEC, block, edit, expire, record, rejected, statuses, until, wait };
export const PLAIN = { contractAddress: 'cc'.repeat(32), compiledContract: SPEC.compiledContract }, OTHER = 'dd'.repeat(32), KEY = { tag: 'schnorr', value: 'fe'.repeat(32) };
export const api = (code: string, reason: string) => Object.assign(new Error(reason), { type: 'DAppConnectorAPIError', code, reason });
export const noDust = () => Object.assign(new Error('Insufficient Funds'), { name: 'InsufficientFundsError' });

/** The browser says that this page is online or in front again: the watch looks at once (else it looks every 15 seconds or later). */
const windowOf = new EventTarget(); setMaxListeners(0, windowOf); /* (many pages of one world have this one window; that a page takes its listeners back: test/race.unit.ts) */ Object.assign(globalThis, { addEventListener: windowOf.addEventListener.bind(windowOf), removeEventListener: windowOf.removeEventListener.bind(windowOf) });
export const online = () => windowOf.dispatchEvent(new Event('online'));

/** What the wallet, the proof and the app do to the requests of one page. */
export class Fault {
  /** The proof, and the wallet's window: they answer when this does. */ prove?: PromiseLike<unknown>; window?: PromiseLike<unknown>;
  /** Asked with the bytes in the wallet's hand, before it relays them: a throw is its answer. */ submit?: (id: string) => void;
  /** After it relayed them: a throw is its answer; else it answers when `answer` does. */ relayed?: (id: string) => void; answer?: PromiseLike<unknown>;
  nextState?: (cur: any) => any; returns?: { value: unknown };
  status: unknown = { status: 'connected', networkId: 'undeployed' }; dust: unknown = { balance: 5n, cap: 10n }; account = ACCOUNT;
  calm() { this.prove = this.window = this.submit = this.relayed = this.answer = this.nextState = this.returns = undefined; this.status = { status: 'connected', networkId: 'undeployed' }; this.dust = { balance: 5n, cap: 10n }; }
}
export type Rows = { type: 'put'; key: string; value: string }[];
export interface Page { s: Opened; d: PayDevice; f: Fault; c?: Joined; plain?: Joined; own?: Joined; closed?: boolean; /** What recover() answered: the person has read it as well. */ heard?: Opened['rows'] }

export class World extends Together {
  /** How often the situation really occurred. */ hits = 0; why: Record<string, number> = {};
  /** Every transaction: what it is. */ made = new Map<string, string>(); deploys: Made[] = []; keys = new Contracts({ read: () => { const w = this.io.read(); return { ...w, landed: Object.fromEntries(Object.entries(w.landed).filter(([id]) => (statuses.get(id) ?? 'SucceedEntirely') === 'SucceedEntirely')) }; }, write: () => {} }); disks = new Map<PayDevice, Map<string, string>>(); pages: Page[] = [];
  /** The indexer answers this instead. */ lies?: (ids: string[], real: () => Promise<any>) => Promise<any>; readFails = 0; waitMs = 400; stallMs = 60_000; /** What 30 seconds are here (refusedSettleMs). */ settleMs = 5; code = ''; screen: string[] = [];
  /** What the app keeps in its private state beside the votes (I235): every request leaves it there, and stateKept() looks for it. */ extra?: unknown;
  hit = (what = 'it') => { this.hits++; this.why[what] = (this.why[what] ?? 0) + 1; };
  /** Counted when it is waited for. */
  counted(what: string, p: Promise<unknown>): PromiseLike<unknown> { return { then: (a: any, b: any) => { this.hit(what); return p.then(a, b); } }; }
  never = (what: string) => this.counted(what, new Promise(() => {}));
  later = (on = true) => edit(this.io, (w) => { w.landOnSubmit = !on; });
  constructor() { super(); this.keys.at.set(SPEC.contractAddress, { key: nameOf(KEY), counter: 0n }); this.keys.at.set(OTHER, { key: nameOf(KEY), counter: 0n }); }

  copies(d: PayDevice): CopyStore {
    let m = this.disks.get(d); if (!m) this.disks.set(d, m = new Map()); const inner = memoryCopies(m), life: Life = d.life;
    return { get: async (k) => { life.live(); return inner.get(k); }, kept: async (k) => { life.live(); return inner.kept(k); }, put: async (k, c, x) => { life.step('copy'); return inner.put(k, c, x); } };
  }
  /** The connected wallet of a page: the questions before a proof (I173), and payments. */
  connected(d: PayDevice, f: Fault) {
    const w = this, { life, bank } = d;
    return {
      getConnectionStatus: async () => { if (f.status instanceof Error) throw f.status; return f.status; }, getDustBalance: async () => { if (f.dust instanceof Error) throw f.dust; return f.dust; }, getShieldedAddresses: async () => ({ shieldedCoinPublicKey: f.account }),
      makeTransfer: async (outputs: any[]) => {
        life.step('wallet asked'); d.asked++; if (f.prove) await f.prove; if (f.window) await f.window; life.live(); const id = randomBytes(32).toString('hex'); bank.txs.set(id, outputs.map((x) => ({ ...x }))); w.made.set(id, `pay ${outputs[0].value}`);
        return { tx: Buffer.from(JSON.stringify({ id, ttl: w.io.read().chainTime + HOUR, pays: outputs.map((x) => ({ ...x, value: String(x.value) })) })).toString('hex') };
      },
      submitTransaction: async (hex: string): Promise<void> => {
        const { id } = JSON.parse(Buffer.from(hex, 'hex').toString()); life.handing = id; life.step('hand over'); d.handed.push(id); f.submit?.(id);
        edit(w.io, (x) => { if (x.landed[id] === undefined) { if (x.landOnSubmit) x.landed[id] = Object.keys(x.landed).length + 1; else x.mempool[id] = true; } }); life.step('answered'); f.relayed?.(id); if (f.answer) await f.answer;
      },
    };
  }
  /** What the app's session needs of the world: the same for this version's page and for an older one's. */
  env(d: PayDevice, f: Fault, hooks: Hooks) {
    const w = this, sdk = sdkOf(w.io, hooks) as any, tools = w.keys.tools(), chain = chainOf(w.io);
    // an address is taken once: of two transactions that deploy it the second one in a block failed
    const first = (id: string) => { const m = w.deploys.find((x) => x.tx === id); return !m || !w.deploys.some((x) => x.address === m.address && x.tx !== id && (statuses.get(x.tx) ?? 'SucceedEntirely') === 'SucceedEntirely' && (w.io.read().landed[x.tx] ?? Infinity) < (w.io.read().landed[id] ?? Infinity)); };
    const real = async (ids: string[]) => { const there = ids.filter((id) => w.io.read().landed[id] !== undefined && first(id)), best = there.find((id) => (statuses.get(id) ?? 'SucceedEntirely') === 'SucceedEntirely') ?? there[0], a: any = await chain.observe(best ? [best] : ids); return a.found && !first(a.found.txId) ? { ...a, found: { ...a.found, status: 'FailFallible' } } : a; };
    return {
      copies: w.copies(d), find: (async (p: any, o: any) => { const r = await find(p, o); return { ...r, callTx: { ...r.callTx, vote: async () => { throw new Error('the unguarded handle was called'); } } }; }) as any, coin: () => f.account,
      sdk: { ...sdk, createUnprovenCallTx: async (p: any, o: any) => {
        const r = await sdk.createUnprovenCallTx(p, o), flat = (x: unknown): string => (Array.isArray(x) ? `[${x.map(flat)}]` : x instanceof Map ? 'Map' : String(x).replace(/#.*$/, '')) /* (FRESH: what is new at every press is no part of what the request is) */, label = `${o.contractAddress === SPEC.contractAddress ? '' : 'plain '}${o.circuitId}(${(o.args ?? []).map(flat).join()})`;
        w.made.set((r.private.unprovenTx as any).id, label); return { ...r, private: { ...r.private, result: f.returns ? f.returns.value : label } };
      } },
      buildDeploy: async (p: any, o: any) => { const n = w.deploys.length, r = await buildDeploy(w.io, w.deploys)(p, o), m = w.deploys[n]; w.made.set(m.tx, `deploy ${o.privateStateId}`); if (m.state?.secret) m.state.secret = 'of the app'; return r; }, // (a constructor that gives the same for the same)
      // the ledger creates an address once: the same deployment in a transaction of its own (start/again.ts), as test/again.unit.ts has it
      sameDeploy: async (was: any, address: string) => { const m = w.deploys.find((x) => x.address === address); if (!m) return null; const tx = randomBytes(32).toString('hex'); w.deploys.push({ ...m, tx }); w.made.set(tx, w.made.get(was.id) ?? w.made.get(m.tx)!); return { id: tx, ttl: w.io.read().chainTime + 600_000 }; },
      authority: { ...tools, replace: async (p: any, ...a: any[]) => { if (f.prove) await f.prove; const before = new Set(w.keys.made.keys()), r = (tools.replace as any)(p, ...a) as Promise<void>; r.catch(() => {}); await wait(0); for (const [id, m] of w.keys.made) if (!before.has(id) && !w.made.has(id)) w.made.set(id, `key ${m.address === OTHER ? 2 : 1}`); return r; } } as any,
      chain: { ...chain, observe: async (ids: string[]) => (w.lies ? w.lies(ids, () => real(ids)) : real(ids)) } as any,
    };
  }
  hooksOf(d: PayDevice, f: Fault): Hooks {
    const keeps = () => this.extra !== undefined;
    return { get prove() { return f.prove as any; }, get balance() { return f.window as any; }, get answer() { return f.answer as any; }, get nextState() { return (f.nextState ?? (keeps() ? (cur: any) => ({ ...cur, votes: cur.votes + 1 }) : undefined)) as any; }, beforeSubmit: () => f.submit?.(d.life.handing), afterSubmit: (id: string) => f.relayed?.(id) } as Hooks;
  }
  /** A page on a device. */
  async page(d: PayDevice = this.d, o: { f?: Fault; store?: boolean; env?: Record<string, unknown>; opts?: Record<string, unknown>; timing?: Record<string, number> } = {}): Promise<Page> {
    const f = o.f ?? new Fault(), hooks = this.hooksOf(d, f), level: any = d.level, get = Object.getPrototypeOf(level)._get;
    level._get = async (...a: unknown[]) => { if (this.readFails > 0) { this.readFails--; this.hit('read failed'); throw new Error('the disk cannot be read'); } return get.apply(level, a); };
    // I281: on another network the page opens stores of other names, and nothing of this device's is in them
    const n = o.env?.networkId === undefined ? undefined : new PayDevice(d.bank, d.made), there = n && { levelFactory: () => n.level, journal: n.journal, deployJournal: n.deploys, transferJournal: n.pays, copies: this.copies(n) };
    const s = await this.open(d, { hooks, ...(o.store === false ? { store: false } : {}), opts: { wallet: this.connected(d, f), ...o.opts }, more: { ...this.env(d, f, hooks), ...there, ...o.env, timing: { waitMs: this.waitMs, stallMs: this.stallMs, refusedSettleMs: this.settleMs, backupMs: 1_500, ...o.timing } } as any });
    const p: Page = { s, d, f }; this.pages.push(p); return p;
  }
  /** What a device has on disk (its Level store). */
  async disk(d: PayDevice): Promise<Rows> {
    for (let i = 0; ; i++) try { const rows: Rows = []; if (d.level.status !== 'open') await d.level.open(); for await (const [key, value] of d.level.iterator()) rows.push({ type: 'put', key, value }); return rows; } catch (e) { if (i > 20) throw e; await wait(2); } // (the provider closes it between two uses)
  }
  /** The same device after its page died; `level`: its store went back to this (a power cut takes what was not on the disk yet: I80). */
  async again(p: Page, o: { level?: Rows; f?: Fault; store?: boolean; timing?: Record<string, number>; env?: Record<string, unknown> } = {}): Promise<Page> {
    p.s.stop(); p.closed = true; const d = await p.d.died(); this.disks.set(d, this.disks.get(p.d) ?? new Map()); const kept = this.p.keys.get(p.d); if (kept) this.p.keys.set(d, kept); // (the key of the backups is in a database of its own) if (this.d === p.d) this.d = d;
    if (o.level) { if (d.level.status !== 'open') await d.level.open(); await d.level.clear(); await d.level.batch(o.level as any); d.life.steps = []; }
    return this.page(d, o);
  }
  stop() { for (const p of this.pages) if (!p.closed) p.s.stop(); }
  /** The transactions that are what `label` says and are in a block. */
  landed(label: string) { return Object.keys(this.io.read().landed).filter((id) => this.made.get(id) === label && (statuses.get(id) ?? 'SucceedEntirely') === 'SucceedEntirely'); }
  /** Everything a node has. */
  all() { const w = this.io.read(); return [...Object.keys(w.landed), ...Object.keys(w.mempool)]; }
}

/** The network or an SDK package was upgraded and this app was not: what the installed packages throw then (I240), and what the reader of an indexer of another version says (I241). */
export const upgraded = (): Error[] => [new UnknownLedgerEraError('v10' as any), new ProviderEraUnsupportedError('proveTx', 'v10' as any, ['v8', 'v9'] as any), new EraMismatchError('ledger8-transaction-on-ledger9-network' as any), new TagParseError('The serialized state does not start with a contract-state version tag from a supported ledger runtime.')];
export const otherSchema = () => new IndexerSchemaError('Unknown field "timestamp" on type "Block". Did you mean "time"?');

// ---------------------------------------------------------------- what a person can press
export interface Act {
  row: string; /** Everything before the press: attached, and whatever the press needs. */ prep(w: World, p: Page, fresh: boolean): Promise<void>;
  /** n: 1 the request, 2 another one of the same kind. */ press(w: World, p: Page, n?: number): Promise<any>;
  /** What the request is, on the chain. */ labels(n: number): string[]; /** How often each part of it took effect. */ count(w: World, n: number): number[];
  /** What must be on the device when it did. */ kept(w: World, p: Page): Promise<void>; /** The hand-over that is struck, of the ones a press makes. */ nth: number; /** It holds private data of the person. */ holds: boolean;
  /** The private state it works on. */ id: string; /** The person has read by now that it is done: nobody presses again. */ told?(w: World, p: Page, n: number): string | undefined; timing?: Record<string, number>; ready?(w: World, p: Page): Promise<void>;
}
export const joined = async (p: Page, fresh: boolean) => { const j = fresh ? await p.s.joinAsNew(SPEC, { votes: 0, secret: 's' }) : await p.s.join(SPEC); if (!j.ok) throw Object.assign(new Error(`join: ${j.advice.code}`), { said: j.advice.code, cause: j.error }); p.c = j.contract; };
const bare = async (p: Page) => { const j = await p.s.join(PLAIN); if (!j.ok) throw Object.assign(new Error(`join: ${j.advice.code}`), { said: j.advice.code, cause: j.error }); p.plain = j.contract; };
/** The state on the device is the one that every landed request of the contract made. */
export async function stateKept(w: World, p: Page, psid = SPEC.privateStateId!) {
  const n = [...w.made].filter(([id, l]) => /^(reveal|claim|vote)/.test(l) && w.landed(l).includes(id)).length, x: any = await rawVault(p.s.vault).forContract(SPEC.contractAddress).get(psid); // (not through the app's view: that would be the app having read it, I83)
  assert.ok(x, 'the private state is not on the device'); assert.equal(x.votes, n, `the state on the device counts ${x.votes} requests, the chain ${n}`); assert.equal(x.secret, 's'); if (w.extra !== undefined) assert.deepStrictEqual(x.extra, w.extra);
}
const plainCount = (labels: (n: number) => string[]) => (w: World, n: number) => labels(n).map((l) => w.landed(l).length);
const act = (a: Omit<Act, 'count' | 'nth' | 'holds' | 'kept' | 'id'> & Partial<Act>): Act => ({ count: plainCount(a.labels), nth: 1, holds: true, id: SPEC.privateStateId!, kept: (w, p) => stateKept(w, p), ...a });
const STEP = ['reveal', 'claimItem', 'claimProceeds'];
export const ACTS: Act[] = [
  act({ row: 'call', prep: (_w, p, fresh) => joined(p, fresh), press: (_w, p, n = 1) => p.c!.callTx.reveal(BigInt(n)), labels: (n) => [`reveal(${n})`] }),
  act({ row: 'plain', holds: false, prep: (_w, p) => bare(p), press: (_w, p, n = 1) => p.plain!.callTx.reveal(BigInt(n)), labels: (n) => [`plain reveal(${n})`], kept: async () => {} }),
  act({ row: 'batch', prep: (_w, p, fresh) => joined(p, fresh), press: (_w, p, n = 1) => p.c!.batch([{ circuit: 'reveal', args: [BigInt(n)] }, { circuit: 'claimItem', args: [BigInt(n)] }]), labels: (n) => [`reveal+claimItem([reveal,${n}],[claimItem,${n}])`] }),
  act({ row: 'deploy', prep: async () => {}, press: (_w, p, n = 1) => p.s.deploy({ ...DEPLOY, privateStateId: `owner${n}` }), labels: (n) => [`deploy owner${n}`],
    count: (w, n) => [new Set(w.landed(`deploy owner${n}`).map((id) => w.deploys.find((m) => m.tx === id)!.address)).size],
    kept: async (w, p) => { for (const m of w.deploys) if (w.landed(w.made.get(m.tx)!).includes(m.tx)) { const h = await held(p.s, m.address, w.made.get(m.tx)!.slice(7)); assert.deepEqual([h.key, h.state], [m.key, m.state], 'the signing key and the first state of a contract that is there'); } } }),
  act({ row: 'key', told: (_w, p, n) => ([...p.s.recovered, ...p.s.rows, ...p.heard ?? []].some((r) => r.authority?.contractAddress === (n === 1 ? SPEC.contractAddress : OTHER) && r.outcome === 'stored') ? 'authority-replaced' : undefined), prep: async (_w, p, fresh) => { await joined(p, fresh); const j = fresh ? await p.s.joinAsNew({ ...SPEC, contractAddress: OTHER }, { votes: 0, secret: 's' }) : await p.s.join({ ...SPEC, contractAddress: OTHER }); if (!j.ok) throw Object.assign(new Error(`join: ${j.advice.code}`), { advice: j.advice }); },
    press: (_w, p, n = 1) => p.s.replaceAuthority({ contractAddress: n === 1 ? SPEC.contractAddress : OTHER, compiledContract: SPEC.compiledContract }), labels: (n) => [`key ${n}`],
    count: (w, n) => { const a = n === 1 ? SPEC.contractAddress : OTHER; return [Number(w.keys.now(a).counter)]; },
    kept: async (w, p) => { for (const a of [SPEC.contractAddress, OTHER]) assert.equal(nameOf(await p.s.vault.getSigningKey(a as any)), w.keys.now(a).key, 'the key the contract takes now is on the device'); } }),
  act({ row: 'pay', prep: async () => {}, press: (_w, p, n = 1) => pay(p.s, `order-${n}`, [{ kind: 'unshielded', type: '0'.repeat(64), value: BigInt(n), recipient: `mn_addr_undeployed1bob${n}` }]), labels: (n) => [`pay ${n}`],
    kept: async (w, p) => { for (const n of [1, 2]) if (w.landed(`pay ${n}`).length) { const r = await record(p.s, PAYMENT); assert.ok(r, 'the record of the payment is on the device'); } } }),
  act({ row: 'steps', nth: 2, prep: (_w, p, fresh) => joined(p, fresh), press: (_w, p, n = 1) => p.c!.steps(`settle:${n}`, Object.fromEntries(STEP.map((x) => [x, (c: any) => c.callTx[x](BigInt(n))]))), labels: (n) => STEP.map((x) => `${x}(${n})`) }),
];
/** Values of an app that the official store gives back as they were (I235), and one that it does not. */
export const KINDS: [string, unknown][] = [['a Map', new Map<unknown, unknown>([['r1', new Set([1n])], [2n, new Date(5)]])], ['a Set', new Set(['b', 'a'])], ['a Date', new Date(0)], ['other bytes', { a: new Uint16Array([1, 2]), b: Buffer.from('ab') }], ['numbers that JSON has not', { least: Infinity, mean: NaN }]], NO_KIND = () => 1;
/** The same account as ACCOUNT, as another version of the wallet writes it. */
export const SPELLED = ShieldedCoinPublicKey.codec.encode('undeployed', new ShieldedCoinPublicKey(Buffer.from(ACCOUNT, 'hex'))).asString();
export const spelled = (f = new Fault()) => { f.account = SPELLED; return f; };
/** The rows whose request takes a value of the app, with one that is new at every press (I230). */
const nonce = (n: number) => `${n}#${randomBytes(6).toString('hex')}`, named = (row: string, press: Act['press'], more: Partial<Act> = {}): Act => ({ ...ACTS.find((a) => a.row === row)!, press, ...more });
export const FRESH: Record<string, Act> = {
  call: named('call', (_w, p, n = 1) => p.c!.callTxWith({ requestId: `press ${n}` }).reveal(nonce(n))),
  plain: named('plain', (_w, p, n = 1) => p.plain!.callTxWith({ requestId: `press ${n}` }).reveal(nonce(n))),
  batch: named('batch', (_w, p, n = 1) => p.c!.batch([{ circuit: 'reveal', args: [nonce(n)] }, { circuit: 'claimItem', args: [nonce(n)] }], { requestId: `press ${n}` })),
  steps: named('steps', (_w, p, n = 1) => p.c!.steps(`settle:${n}`, Object.fromEntries(STEP.map((x) => [x, (c: any) => c.callTxWith({ requestId: x })[x](nonce(n))])))),
  deploy: named('deploy', (_w, p, n = 1) => p.s.deploy({ ...DEPLOY, privateStateId: `owner${n}`, args: [nonce(n)] } as any)),
  key: named('key', (_w, p, n = 1) => p.s.replaceAuthority({ contractAddress: n === 1 ? SPEC.contractAddress : OTHER, compiledContract: SPEC.compiledContract, signingKey: { tag: 'schnorr', value: createHash('sha256').update(String(nonce(n))).digest('hex') } })),
};
/** One word or two for what a press said. */
export const codeOf = (r: any): string => (r.ok ? `ok${r.backup ? ' behind' : ''}` : `${r.step === undefined ? '' : `${r.step}: `}${r.status} ${r.advice.code}${r.sendAgain ? ' again' : ''}`);
const TEXTS = new Map<string, string>(); for (const lang of ['ko', 'en'] as const) { for (const [k, v] of Object.entries(SAY)) TEXTS.set((v as any)[lang], k); for (const c of ADVICE_CODES) TEXTS.set(textOf(c, lang), c); }
export const textCode = (text: string) => TEXTS.get(text);
/** A sentence a person can read: one, whole, of a code that exists. */
export const sentence = (a: any) => { assert.ok(a && ADVICE_CODES.includes(a.code), `no advice: ${JSON.stringify(a)}`); assert.ok(a.text.length > 10 && !/[\n{}]|undefined|NaN/.test(a.text), a.text); };
export { DEPLOY };

// ---------------------------------------------------------------- the first example of docs/START.md, as it stands, on such a page
const START = [...readFileSync(new URL('../docs/START.md', import.meta.url), 'utf8').matchAll(/```ts\n([\s\S]*?)```/g)].map((m) => m[1]), Fn = Object.getPrototypeOf(async () => {}).constructor;
interface Doc { vote(n: bigint): Promise<unknown>; onNewParticipantButton(): Promise<void>; joined(): boolean; shown: string[]; button: { disabled: boolean }; cancel: any; last: any; press?: Promise<unknown> }
const docs = new WeakMap<Page, Doc>(); export const doc = (p: Page) => docs.get(p)!;
export async function docPage(p: Page): Promise<Doc> {
  const shown: string[] = [], button = { disabled: false }, cancel: any = { hidden: true, onclick: null }, d = { shown, button, cancel } as unknown as Doc, hear = (list: any[], f: (...x: any[]) => void) => { const push = list.push.bind(list); list.push = (...x: any[]) => { const n = push(...x); f(...x); return n; }; };
  const watched = (j: any) => (j.ok ? { ...j, contract: { ...j.contract, callTx: { vote: async (...a: unknown[]) => (d.last = await j.contract.callTx.vote(...a)) } } } : j);
  const names: Record<string, unknown> = {
    startCallGuard: async (o: any) => { hear(p.s.rows, (...rs) => o.onChange(rs)); hear(p.s.needs, (n) => o.onBackupNeeded(n)); hear(p.s.texts, (t) => o.onBackup(t ? { text: t } : null)); return new Proxy(p.s, { get: (s: any, k) => (k === 'join' || k === 'joinAsNew' ? async (...a: unknown[]) => watched(await s[k](...a)) : typeof s[k] === 'function' ? s[k].bind(s) : s[k]) }); },
    providers: {}, wallet: undefined, INDEXER_GRAPHQL_URL: 'http://indexer.test', contractAddress: SPEC.contractAddress, compiledContract: SPEC.compiledContract, freshPrivateState: () => ({ votes: 0, secret: 's' }), sendButton: button, cancelButton: cancel, show: (x: string) => { shown.push(x); }, backupNotice: () => {}, refresh: async () => {}, codeBox: {}, prompt: () => null, document: {}, URL: {},
  };
  const page: any = await new Fn(...Object.keys(names), `${ts.transpile(`${START[1]}\n${START[0].replace(/^import .*\n/, '')}`, { target: ts.ScriptTarget.ES2022 })}\nreturn { vote, onNewParticipantButton, joined: () => joined };`)(...Object.values(names)); Object.assign(d, page); docs.set(p, d); return d;
}
export const DOCS: Act = act({
  row: 'docs', id: 'voter', timing: { watchMinMs: 5 }, labels: (n) => [`vote(${n})`], kept: (w, p) => stateKept(w, p, 'voter'),
  prep: async (_w, p, fresh) => { const d = await docPage(p); if (fresh) await d.onNewParticipantButton(); if (!d.joined()) { const c = textCode(d.shown.at(-1)!); throw Object.assign(new Error(`the page did not join: ${d.shown.at(-1)}`), { said: c }); } },
  /** A person presses the button; one that is off cannot be pressed. What the page shows at the end is what the press said. */
  press: async (_w, p, n = 1) => {
    const d = doc(p); if (d.button.disabled) return { ok: false, status: 'waiting', sendAgain: false, advice: { kind: 'auto', code: 'checking', text: 'the button is off' } };
    d.last = undefined; const from = d.shown.length, r0 = d.vote(BigInt(n)); await r0; const r = d.last, said = d.shown.slice(from).filter((x) => !x.startsWith('보내는 중'));
    assert.ok(said.some((x) => (r.ok ? x.startsWith('반영됐어요.') : x === r.advice.text)), `the page shows ${JSON.stringify(said)}, the press said ${codeOf(r)}`); if (r.sendAgain) assert.ok(!d.button.disabled || r.advice.kind === 'auto', `"${codeOf(r)}", and the button is off`); return r;
  },
  /** Until the button is back, or the page has said how it ended. */ ready: async (w, p) => { const d = doc(p); for (let i = 0; d.button.disabled && i < 400 && !DOCS.told!(w, p, 1); i++) { if (i % 40 === 20) { block(w.io); online(); } await wait(5); } },
  told: (_w, p) => { const x = doc(p).shown.map((y) => textCode(bareText(y))).find((c) => c === 'saved' || c === 'refused-landed'); return x; },
});
