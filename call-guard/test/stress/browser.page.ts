// The page of test/stress/browser.ts: startCallGuard with the browser's own IndexedDB, Web Locks, BroadcastChannel and WebCrypto. The chain and the wallet are the
// server of the test; midnight-js is a fake that writes each request into the log of the next private state, so what is stored says which requests it holds.
import { startCallGuard } from '../../start/index.ts';
import { onlyBalances } from '../../src/providers.ts';
const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join(''), MAIN = 'a1'.repeat(32), SECRET = 'PLAINTEXT-PRIVATE-VALUE';
const post = async (p: string, b: unknown): Promise<any> => { const r = await fetch(p, { method: 'POST', body: JSON.stringify(b) }), v = await r.json(); if (v.error) throw Object.assign(new Error(v.error), v.dapp ? { type: 'DAppConnectorAPIError', code: v.error, reason: v.error } : {}); return v; };
const labelled = (o: any): string[] => (o.calls ? o.calls.map((c: any) => [c.circuitId ?? c.circuit, c.args ?? []]) : /\+/.test(o.circuitId) ? o.args.map((c: any) => [c[0], c.slice(1)]) : [[o.circuitId, o.args ?? []]]).map(([c, a]: any) => `${c}(${a[0]})`);
const sdk = {
  era: 'v9', inspect: (t: any) => ({ txIds: [t.id], ttl: t.ttl, zswap: [], dust: [] }), txBytes: (t: any) => new TextEncoder().encode(JSON.stringify(t)), fromBytes: (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)),
  async createUnprovenCallTx(p: any, o: any) { const cur = await p.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId), labels = labelled(o), id = hex(); return { private: { nextPrivateState: { ...cur, log: [...cur.log, ...labels], last: id }, result: labels.join('+'), unprovenTx: { id, ttl: Date.now() + 600_000, labels } }, public: { nextContractState: 'cs' } }; },
  async submitTxAsync(p: any, o: any) { return p.midnightProvider.submitTx(await p.walletProvider.balanceTx(o.unprovenTx)); },
};
const providers = {
  config: { networkId: 'undeployed' }, publicDataProvider: { queryContractState: async (a: string) => (a === MAIN || (await post('/contract', a)).there ? {} : null) }, midnightProvider: { submitTx: async (t: any) => { await post('/submit', t); return t.id; } },
  walletProvider: { getCoinPublicKey: () => 'c0'.repeat(32), getEncryptionPublicKey: () => 'e0'.repeat(32), balanceTx: onlyBalances(async (t: any) => { await post('/window', {}); return t; }) },
};
const wallet: any = {
  getConnectionStatus: async () => ({ status: 'connected', networkId: 'undeployed' }), getDustBalance: async () => ({ balance: 5n, cap: 10n }), getShieldedAddresses: async () => ({ shieldedCoinPublicKey: 'c0'.repeat(32) }),
  makeTransfer: async (o: any[]) => { await post('/window', {}); return { tx: JSON.stringify({ id: hex(), ttl: Date.now() + 600_000, labels: [`pay(${o[0].recipient})`] }).split('').map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('') }; },
  submitTransaction: async (h: string) => { await post('/submit', JSON.parse(h.match(/../g)!.map((x) => String.fromCharCode(parseInt(x, 16))).join(''))); },
};
const wild: string[] = []; addEventListener('unhandledrejection', (e) => { wild.push(String((e.reason as any)?.stack ?? e.reason).slice(0, 400)); });
const heard: any[] = [], row = (r: any) => ({ code: r.advice.code, outcome: r.outcome, at: r.pressedAt, circuit: r.circuitId, pay: r.payment?.paymentId, steps: r.steps, deploy: r.deployment?.privateStateId, text: r.advice.text }), spec = { contractAddress: MAIN, privateStateId: 'me', compiledContract: {} };
const told = (r: any) => ({ ok: r.ok, status: r.status, code: r.advice?.code, first: r.advice?.first, text: r.advice?.text, again: r.sendAgain, why: r.ok ? '' : String(r.error?.stack ?? r.error).slice(0, 500) });
let cg: any, contract: any;
const t: any = (window as any).t = {
  ready: false, wild, heard,
  start: async () => {
    if (cg) return { ok: true };
    try {
      cg = await startCallGuard({ providers: providers as any, name: 'stress-dapp', indexerUri: `${location.origin}/graphql`, lang: 'en', wallet, onChange: (rs: any) => { for (const r of rs) heard.push(row(r)); }, onBackupNeeded: () => {}, backupStore: (globalThis as any).backupStore }, {
        sdk: sdk as any, timing: { pollMs: 50 }, transferTools: { paidIn: async () => [1], sameAccount: (a: string, b: string) => a === b } as any,
        find: async (p: any, o: any) => { const ps = p.privateStateProvider; if ('initialPrivateState' in o) await ps.forContract(o.contractAddress).set(o.privateStateId, o.initialPrivateState); const state = await ps.forContract(o.contractAddress).get(o.privateStateId); if (state === null) throw Object.assign(new Error(`No private state found at private state ID '${o.privateStateId}'`), { name: 'PrivateStateNotFoundError' });
          let signingKey = await ps.getSigningKey(o.contractAddress); if (!signingKey) await ps.setSigningKey(o.contractAddress, signingKey = { tag: 'schnorr', value: 'ab'.repeat(32) }); const no = async () => { throw new Error('unguarded'); }; return { era: 'v9', compiledContract: o.compiledContract, contractAddress: o.contractAddress, callTx: { reveal: no, claimItem: no, claimProceeds: no }, deployTxData: { era: 'v9', private: { signingKey, initialPrivateState: state }, public: { contractAddress: o.contractAddress } } } as any; },
        buildDeploy: async (_p: any, o: any) => { const address = hex(); return { era: 'v9', public: { contractAddress: address, initialContractState: 'cs' }, private: { signingKey: { tag: 'schnorr', value: hex() }, initialPrivateState: o.initialPrivateState, unprovenTx: { id: hex(), address, ttl: Date.now() + 600_000, labels: [`deploy(${o.privateStateId})`] } } } as any; },
      } as any); return { ok: true };
    } catch (e: any) { cg = undefined; return { ok: false, code: e?.advice?.code, why: String(e?.stack ?? e).slice(0, 500) }; }
  },
  join: async (fresh = false) => { if (contract) return { ok: true }; const j = fresh ? await cg.joinAsNew(spec, { secret: SECRET, log: [] }) : await cg.join(spec); if (j.ok) contract = j.contract; return told(j); },
  setUp: async () => { const b = await cg.setUpBackup(); if (!b.ok) return told(b); const c = b.confirmed ? { ok: true } : await cg.confirmCode(b.code.split('-')[cg.codeQuestion().group - 1]); return { ok: c.ok, code: b.code }; },
  press: async (f: string, id: string) => {
    const at = Date.now(), r = f === 'pay' ? await cg.transfer({ paymentId: id, outputs: [{ kind: 'unshielded', type: '0'.repeat(64), value: 5n, recipient: id }] }) : f === 'deploy' ? await cg.deploy({ compiledContract: {}, privateStateId: id, initialPrivateState: { secret: SECRET, log: [] } }) : f === 'batch' ? await contract.batch([{ circuit: 'reveal', args: [id] }, { circuit: 'claimItem', args: [id] }])
      : f === 'steps' ? await contract.steps(`s:${id}`, { a: (q: any) => q.callTx.reveal(id), b: (q: any) => q.callTx.claimItem(id), c: (q: any) => q.callTx.claimProceeds(id) }) : await contract.callTx.reveal(id); return { ...told(r), at };
  },
  takeOver: async () => told(await cg.takeOver()), recover: async () => (await cg.recover()).map(row), restore: async (code: string) => told(await cg.restoreBackup(null, code)),
  held: async (address = MAIN, id = 'me') => { const s = await cg.vault.forContract(address).get(id); return s ? { log: s.log, secret: s.secret } : null; },
  locks: async () => (await navigator.locks.query()).held!.filter((l) => l.mode === 'exclusive').map((l) => l.name),
  /** Whether the private value is anywhere in this origin's databases as it is. */
  plain: async () => { const hits: string[] = []; for (const { name } of await indexedDB.databases()) { const db = await new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(name!); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); for (const s of db.objectStoreNames) { const all = await new Promise<any[]>((ok, no) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const text = (x: any): string => (typeof x === 'string' ? x : x instanceof Uint8Array ? new TextDecoder('latin1').decode(x) : x instanceof ArrayBuffer ? text(new Uint8Array(x)) : x && typeof x === 'object' ? Object.values(x).map(text).join('\n') : ''); if (all.some((x) => text(x).includes(SECRET))) hits.push(`${name}/${s}`); } db.close(); } return hits; },
};
t.ready = true;
