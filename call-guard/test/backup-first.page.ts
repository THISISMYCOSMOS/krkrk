// The page of test/backup-first.browser.ts: startCallGuard with backup: 'first' and the browser's own storage, locks and WebCrypto at full cost; a fake
// midnight-js and wallet. ?place=store: the client of docs/BACKUP-STORE.en.md (the test puts it into globalThis.backupStore); window: the window for a folder
// answers with a folder of the origin's own file system; hand: neither; remind: backup: 'remind' and no file, to compare times with.
import { startCallGuard } from '../start/index.ts';
const derived: { rounds: number; ms: number }[] = [];
for (const f of ['deriveKey', 'deriveBits'] as const) { const was = (crypto.subtle as any)[f].bind(crypto.subtle); (crypto.subtle as any)[f] = async (...a: any[]) => { const t = performance.now(), r = await was(...a); if (a[0]?.name === 'PBKDF2') derived.push({ rounds: a[0].iterations, ms: Math.round(performance.now() - t) }); return r; }; }
const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
const post = async (p: string, b: unknown) => (await fetch(p, { method: 'POST', body: JSON.stringify(b) })).json();
const asked = new URLSearchParams(location.search), place = asked.get('place') ?? 'store', MAIN = 'a1'.repeat(32);
const mine = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('backups', { create: true });
const files = async () => { const out: { name: string; text: string; at: number }[] = []; for await (const h of (await mine() as any).values()) { if (!h.name.endsWith('.cgbackup')) continue; /* (the browser's own, while it writes) */ for (let i = 1; ; i++) try { const f = await h.getFile(); out.push({ name: h.name, text: await f.text(), at: f.lastModified }); break; } catch (e) { if (i === 5) throw e; } } return out.sort((a, b) => a.at - b.at); };
const inFile = async () => (await files()).at(-1) ?? { name: '', text: '', at: 0 };
/** What the program that brings files from one device to the other does. */
const put = async (name: string, text: string) => { const w = await (await (await mine()).getFileHandle(name, { create: true })).createWritable(); await w.write(text); await w.close(); };
(window as any).showDirectoryPicker = place === 'window' ? mine : undefined;
const sdk = {
  era: 'v9', inspect: (t: any) => ({ txIds: [t.id], ttl: t.ttl, zswap: [], dust: [] }),
  txBytes: (t: any) => new TextEncoder().encode(JSON.stringify(t)), fromBytes: (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)),
  async createUnprovenCallTx(p: any, o: any) { const cur = await p.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId); return { private: { nextPrivateState: { ...cur, votes: cur.votes + 1n, last: hex() }, result: [], unprovenTx: { id: hex(), ttl: Date.now() + 600_000, secret: cur.secret } }, public: { nextContractState: 'cs' } }; },
  async submitTxAsync(p: any, o: any) { return p.midnightProvider.submitTx(o.unprovenTx); },
};
let pressed = 0; const took: number[] = [], needs: string[] = [], notices: (string | null)[] = [];
const providers = {
  config: { networkId: 'undeployed' }, walletProvider: { getCoinPublicKey: () => 'c0'.repeat(32), getEncryptionPublicKey: () => 'e0'.repeat(32) },
  publicDataProvider: { queryContractState: async (a: string) => (a === MAIN || (await post('/contract', a)) ? {} : null) },
  // the wallet: what the file holds at this very moment goes along (the test looks into the store by itself)
  midnightProvider: { submitTx: async (t: any) => { took.push(performance.now() - pressed); await post('/submit', { id: t.id, address: t.address, secret: t.secret, ...(place === 'window' ? { file: await inFile() } : {}) }); return t.id; } },
};
const spec = (contractAddress = MAIN) => ({ contractAddress, privateStateId: contractAddress === MAIN ? 'voter' : 'owner', compiledContract: {} }), secret = hex();
if (asked.has('peek')) (window as any).t = { ready: true, inFile, files }; else try {
const cg = await startCallGuard({ providers, name: 'first-dapp', indexerUri: `${location.origin}/graphql`, lang: 'en', ...(place === 'unwired' ? {} : place === 'remind' ? { backup: 'remind' as const } : { onBackupNeeded: (n) => { needs.push(n.advice.code); } }), onBackup: (a) => { notices.push(a?.code ?? null); },
  ...(place === 'store' ? { backupStore: (globalThis as any).backupStore } : {}) }, {
  sdk: sdk as any, timing: { pollMs: 50 },
  find: async (p: any, o: any) => ({ era: 'v9', compiledContract: o.compiledContract, contractAddress: o.contractAddress, callTx: { vote: async () => { throw new Error('unguarded'); } }, deployTxData: { era: 'v9', private: { signingKey: await p.privateStateProvider.getSigningKey(o.contractAddress) }, public: { contractAddress: o.contractAddress } } }),
  buildDeploy: async (_p: any, o: any) => { const address = hex(); return { era: 'v9', public: { contractAddress: address }, private: { signingKey: { tag: 'schnorr', value: hex() }, initialPrivateState: o.initialPrivateState, unprovenTx: { id: hex(), address, ttl: Date.now() + 600_000 } } }; },
});
const of = (r: any) => ({ ok: r.ok, status: r.status, code: r.advice?.code, backup: r.backup, contractAddress: r.contractAddress, earlier: !!r.earlier, why: r.ok ? '' : String(r.error?.stack ?? r.error).slice(0, 400) });
const joined = new Map<string, any>();
const contract = async (a?: string) => { const at = a ?? MAIN; if (!joined.has(at)) { const j: any = await cg.join(spec(at)); if (!j.ok) throw new Error(`join: ${j.advice.code}`); joined.set(at, j.contract); } return joined.get(at); };
(window as any).t = {
  ready: true, needs: () => needs, notices: () => notices, derived: () => derived.splice(0), took: () => took.splice(0), inFile, files, put, takeOver: async () => of(await cg.takeOver()), auto: () => cg.autoBackup(), recovered: () => cg.recovered.map((r) => r.advice.code),
  begin: async () => { const j: any = await cg.joinAsNew(spec(), { votes: 0n, secret }); if (!j.ok) throw j.error; joined.set(MAIN, j.contract); return true; },
  setUp: async () => { const b: any = await cg.setUpBackup(); if (!b.ok) return of(b); const c = b.confirmed ? { ok: true } : await cg.confirmCode(b.code.split('-')[cg.codeQuestion().group - 1]); return { ok: c.ok, code: b.code, how: b.how, file: b.file ? await b.file.text() : undefined }; },
  vote: async (a?: string) => { const c = await contract(a); pressed = performance.now(); return of(await c.callTx.vote(1)); },
  deploy: async () => { pressed = performance.now(); const r: any = await cg.deploy({ compiledContract: {}, privateStateId: 'owner', initialPrivateState: { votes: 0n, secret: hex() } }); if (r.ok) joined.set(r.contractAddress, r.contract); return of(r); },
  restore: async (file: string | null, code: string) => { const r = await cg.restoreBackup(file, code); return of(r); },
  held: async (a?: string) => { const s = spec(a), x: any = await cg.vault.forContract(s.contractAddress).get(s.privateStateId); return { votes: x ? Number(x.votes) : null, secret: x?.secret, key: (await cg.vault.getSigningKey(s.contractAddress as any)) !== null }; },
  pending: async () => (await cg.guard.pending()).entries.length,
  /** Every CryptoKey in this origin's databases: whether its bytes can be read out. */
  keys: async () => { const out: string[] = []; for (const { name } of await indexedDB.databases()) { const db = await new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(name!); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    for (const s of db.objectStoreNames) { const all = await new Promise<any[]>((ok, no) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
      const walk = async (x: any): Promise<void> => { if (x instanceof CryptoKey) out.push(`${name}: ${x.algorithm.name} ${x.extractable ? 'EXTRACTABLE' : await crypto.subtle.exportKey('raw', x).then(() => 'EXPORTED', (e) => e.name)}`); else if (x && typeof x === 'object' && !(x instanceof Uint8Array)) for (const v of Object.values(x)) await walk(v); }; for (const x of all) await walk(x); } db.close(); } return out; },
};
} catch (e: any) { (window as any).t = { ready: true, failed: () => e?.advice?.code ?? String(e) }; }
