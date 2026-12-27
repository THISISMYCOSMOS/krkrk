// The real-Lace checks of the start path (README.md): startCallGuard() as an app uses it, over the connected wallet that lace.cjs left in window.A.
// Contract: test/rolling/rolling.compact (test/lace/contract/rolling): only the holder of the newest private state can call it, so a lost state or
// a double send shows. window.T is what start.cjs drives; window.T.log holds every mark with its time.
import { indexerPublicDataProvider } from '@midnightntwrk/midnight-js-indexer-public-data-provider';
import { httpClientProofProvider } from '@midnightntwrk/midnight-js-http-client-proof-provider';
import { ZKConfigProvider, createProverKey, createVerifierKey, createZKIR, createMidnightProviderFromHandlers, createWalletProviderFromHandlers } from '@midnightntwrk/midnight-js-types';
import { deserializeTransactionAtStage } from '@midnightntwrk/midnight-js-protocol/transaction';
import { Transaction } from '@midnightntwrk/midnight-js-protocol/v9';
import { CompiledContract } from '@midnightntwrk/midnight-js-protocol/v9/compact-js';
import { ContractState } from '@midnightntwrk/midnight-js-protocol/v9/compact-runtime';
import * as R from '../contract/rolling/contract/index.js';
import { startCallGuard, type BackupStore } from '../../../start/index.ts';

const W = window as any, log: any[] = [], mark = (kind: string, more: object = {}) => { log.push({ t: Math.round(performance.now()), kind, ...more }); };
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(''), unhex = (s: string) => Uint8Array.from(s.match(/../g)!, (x) => parseInt(x, 16));
class Zk extends ZKConfigProvider<string> {
  private async at(p: string) { const r = await fetch(`/zk/${p}`); if (!r.ok) throw new Error(`zk ${p}: ${r.status}`); return new Uint8Array(await r.arrayBuffer()); }
  async getZKIR(c: string) { return createZKIR(await this.at(`zkir/${c}.bzkir`)); }
  async getProverKey(c: string) { return createProverKey(await this.at(`keys/${c}.prover`)); }
  async getVerifierKey(c: string) { return createVerifierKey(await this.at(`keys/${c}.verifier`)); }
  async getArtifactRuntimeVersion() { return (await (await fetch('/zk/compiler/contract-info.json')).json())['runtime-version']; }
}
const compiled = CompiledContract.make('Rolling', R.Contract).pipe(CompiledContract.withWitnesses({ secretKey: ({ privateState: p }: any) => [p, p.sk], currentSeq: ({ privateState: p }: any) => [p, p.seq], rolled: ({ privateState: p }: any) => [{ ...p, seq: p.seq + 1n }, []] } as any), CompiledContract.withCompiledFileAssets('/zk')) as any;
/** The client of docs/BACKUP-STORE.en.md, for examples/backup-store.mjs on another port. */
const shelf = (base: string): BackupStore => { const at = (id: string) => `${base}/${id}`, answer = (r: Response) => { if (!r.ok) throw new Error(`backup store: ${r.status}`); return r; }, tag = (r: Response) => r.headers.get('etag') ?? undefined; return {
  async get(id) { const r = await fetch(at(id), { cache: 'no-store' }); if (r.status === 404) return null; return { text: await answer(r).text(), version: tag(r) }; },
  async put(id, text, { ifVersion } = {}) { const r = await fetch(at(id), { method: 'PUT', body: text, headers: ifVersion ? { 'If-Match': ifVersion } : { 'If-None-Match': '*' } }); if (r.status === 412) return { ok: false, conflict: true }; return { ok: true, version: tag(answer(r)) }; },
  async delete(id, { ifVersion } = {}) { const r = await fetch(at(id), { method: 'DELETE', headers: ifVersion ? { 'If-Match': ifVersion } : {} }); if (r.status === 412) return { ok: false, conflict: true }; answer(r); return { ok: true }; },
}; };
/** What the wallet is made to answer once: an error of the connector instead of its own answer. relay: it does what it was asked all the same. */
let inject: { step: 'balance' | 'submit'; code: string; reason: string; relay?: boolean } | null = null;
const failing = (step: 'balance' | 'submit') => { if (inject?.step !== step) return null; const x = inject; inject = null; return { ...x, e: Object.assign(new Error(x.reason), { type: 'DAppConnectorAPIError', code: x.code, reason: x.reason }) }; };
/** The next transactions of the wallet get one other digit near their end: the node refuses them (Custom error), and Lace does not say so. */
let spoil = 0; const spoiled = (h: string) => { const n = h.length - 20; return h.slice(0, n) + (h[n] === '0' ? '1' : '0') + h.slice(n + 1); };
let cg: any, pdp: any, rows: any[] = []; const said: any[] = []; const contracts: any[] = [];
/** An error and what caused it: class, code and the start of the words. */
const chain = (e: any) => { const a: string[] = []; for (let i = 0; e && i < 6; e = e.cause, i++) a.push(`${e.name}${e.code ? `/${e.code}` : ''}: ${String(e.message ?? e).slice(0, 160)}`); return a.join(' <- '); };
const brief = (r: any) => (r.ok ? { ok: true, txId: r.result?.public?.txId ?? r.result?.txId, ...(r.earlier ? { earlier: r.earlier.outcome } : {}) } : { ok: false, status: r.status, code: r.advice.code, sendAgain: r.sendAgain, text: r.advice.text, error: chain(r.error) });
W.T = {
  log, get rows() { return rows.map((r) => ({ outcome: r.outcome, code: r.advice.code, text: r.advice.text, cancel: !!r.cancel })); }, cancel: () => rows.find((r) => r.cancel)?.cancel(),
  set inject(x: any) { inject = x; },
  spoil(n: number) { spoil = n; },
  /** o.check: give the wallet, as the documents say (account, check before the proof, payments); o.store: the address of the app's backup store, and the backup first; without it 'remind'; o.prover: another proof server; o.lang. */
  async start(o: { check?: boolean; store?: string; prover?: string; lang?: 'ko' | 'en' } = {}) {
    const a = W.A, conf = await a.getConfiguration(), { shieldedCoinPublicKey: coin, shieldedEncryptionPublicKey: enc } = await a.getShieldedAddresses(), zk = new Zk();
    const walletProvider: any = createWalletProviderFromHandlers({ getCoinPublicKey: () => coin, getEncryptionPublicKey: () => enc, v8: async () => { throw new Error('no ledger 8 here'); },
      v9: async (tx: any) => { mark('asked'); const x = failing('balance'); if (x) throw x.e; try { const { tx: b } = await a.balanceUnsealedTransaction(hex(tx.serialize())); mark('approved'); return deserializeTransactionAtStage('v9', 'Finalized', unhex(spoil > 0 ? (spoil--, spoiled(b)) : b)); } catch (e: any) { mark('no', { code: e?.code, reason: e?.reason }); throw e; } } } as any);
    const midnightProvider: any = createMidnightProviderFromHandlers({ v8: async () => { throw new Error('no ledger 8 here'); }, v9: async (l: any) => {
      const tx: any = l.deserialize({ v9: Transaction }), id = String(tx.identifiers()[0]), b = hex(tx.serialize()); mark('handed', { id }); const x = failing('submit');
      if (x) { if (x.relay) { void a.submitTransaction(b).then(() => mark('relayed', { id }), () => {}); await new Promise((r) => setTimeout(r, 1500)); } mark('no', { code: x.code }); throw x.e; }
      await a.submitTransaction(b); mark('submitted', { id }); return id; } } as any);
    pdp = indexerPublicDataProvider(conf.indexerUri, conf.indexerWsUri); const inner: any = httpClientProofProvider(o.prover ?? conf.proverServerUri ?? 'http://localhost:6300', zk);
    const proofProvider = new Proxy(inner, { get: (t, k) => (k !== 'proveTx' ? (typeof t[k] === 'function' ? t[k].bind(t) : t[k]) : async (...x: unknown[]) => { mark('proving'); const r = await t.proveTx(...x); mark('proved'); return r; }) });
    cg = await startCallGuard({ name: 'lace-real', indexerUri: conf.indexerUri, lang: o.lang ?? 'en', onChange: (r) => { rows = r; said.push(...r); mark('rows', { codes: r.map((y) => y.advice.code) }); }, ...(o.check || o.store ? { wallet: a } : {}), ...(o.store ? { backupStore: shelf(o.store), onBackupNeeded: (n: any) => mark('backup-needed', { text: n.advice.text }), onBackup: (n: any) => mark('backup-says', { code: n?.code ?? null }) } : { backup: 'remind' as const }),
      providers: { publicDataProvider: pdp, zkConfigProvider: zk, proofProvider, walletProvider, midnightProvider, config: { networkId: conf.networkId, ttlSeconds: 600 } } as any });
    return { recovered: cg.recovered.map((r: any) => [r.outcome, r.advice.code]), conf };
  },
  /** The backup button: the code is shown, one part of it is asked for and typed. */
  async setUp() { let code = ''; const b = await cg.setUpBackup({ showCode: async (c: string) => { code = c; }, ask: async (q: string) => code.split('-')[['first', 'second', 'third', 'fourth', 'fifth', 'sixth'].findIndex((w) => q.includes(` ${w} `))] ?? '', saveFile: async () => {} }); return { ok: b.ok, how: b.how, confirmed: b.confirmed, text: b.advice.text, code }; },
  /** Another device: the code alone. */
  async restore(code: string) { const b = await cg.restoreBackup(null, code); return { ok: b.ok, code: b.advice.code, text: b.advice.text }; },
  /** A payment of the wallet's own NIGHT. */
  async pay(paymentId: string, recipient: string, value: string) { const t = performance.now(), from = log.length, r = await cg.transfer({ paymentId, outputs: [{ kind: 'unshielded', type: '0'.repeat(64), value: BigInt(value), recipient }] }); return { ...brief(r), txId: r.txId, ms: Math.round(performance.now() - t), log: log.slice(from) }; },
  /** Two calls as named steps. */
  async steps(name: string, n = contracts.length - 1) { const t = performance.now(), r = await contracts[n].steps(name, { one: (c: any) => c.callTx.use(), two: (c: any) => c.callTx.use() }); return { ...(r.ok ? { ok: true } : brief(r)), done: r.done, of: r.of, ms: Math.round(performance.now() - t) }; },
  async deploy() { const r = await cg.deploy({ compiledContract: compiled, privateStateId: 'rolling', initialPrivateState: { sk: crypto.getRandomValues(new Uint8Array(32)), seq: 0n } }); if (r.ok) contracts.push(r.contract); return { ...brief(r), address: r.contractAddress }; },
  async join(contractAddress: string, fresh = false) { const spec = { contractAddress, compiledContract: compiled, privateStateId: 'rolling' }, r = fresh ? await cg.joinAsNew(spec, { sk: new Uint8Array(32), seq: 0n }) : await cg.join(spec); if (r.ok) contracts.push(r.contract); return r.ok ? { ok: true, n: contracts.length - 1 } : brief(r); },
  async press(n = contracts.length - 1) { const t = performance.now(), from = log.length; mark('press', { n }); const r = brief(await contracts[n].callTx.use()); mark('end', { n, ...r }); return { ...r, ms: Math.round(performance.now() - t), log: log.slice(from) }; },
  recover: async () => { const rs = await cg.recover(); said.push(...rs); return rs.map((r: any) => [r.outcome, r.advice.code]); },
  /** The person has seen every sentence there was. */
  seen: async () => { for (const r of said.splice(0)) await r.acknowledge?.(); },
  /** uses on the chain, seq on this device, open entries. */
  async books(a: string) { const s = await cg.vault.forContract(a).get('rolling'), l: any = R.ledger((await pdp.queryContractState(a)).contractState.deserialize({ v9: ContractState }).data); return { chain: Number(l.uses), device: Number(s?.seq ?? -1), open: (await cg.guard.pending()).entries.filter((e: any) => e.contractAddress === a && !e.landed).map((e: any) => e.phase) }; },
  stop: () => cg?.stop(),
};
document.title = 'ready';
