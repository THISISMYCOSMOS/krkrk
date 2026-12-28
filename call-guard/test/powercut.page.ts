// The page of test/powercut.ts: startCallGuard with the browser's own storage; ?copies=no leaves out the second place (I80).
import { startCallGuard } from '../start/index.ts';
const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
const post = async (p: string, b: unknown) => (await fetch(p, { method: 'POST', body: JSON.stringify(b) })).json();
const spec = { contractAddress: 'a1'.repeat(32), privateStateId: 'me', compiledContract: {} };
const none = { get: async () => null, kept: async () => null, put: async () => {} };
const sdk = {
  era: 'v9', inspect: (t: any) => ({ txIds: [t.id], ttl: t.ttl, zswap: [], dust: [] }),
  async createUnprovenCallTx(p: any, o: any) { const cur = await p.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId); return { private: { nextPrivateState: { ...cur, votes: cur.votes + 1n }, result: [], unprovenTx: { id: hex(), ttl: Date.now() + 600_000 } }, public: { nextContractState: 'cs' } }; },
  async submitTxAsync(p: any, o: any) { return p.midnightProvider.submitTx(o.unprovenTx); },
};
const events: string[] = [];
// test/autofile.browser.ts: the window a person would see answers with a folder of the origin's own file system: a real FileSystemDirectoryHandle
const mine = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('backups', { create: true });
const files = async () => { const out: [string, string, number][] = []; for await (const h of (await mine() as any).values()) { if (!h.name.endsWith('.cgbackup')) continue; /* (the browser's own, while it writes) */ for (let i = 1; ; i++) try { const f = await h.getFile(); out.push([h.name, await f.text(), f.lastModified]); break; } catch (e) { if (i === 5) throw e; } } return out.sort((a, b) => a[2] - b[2]); };
const inFile = async () => (await files()).at(-1)?.[1] ?? '';
if (new URLSearchParams(location.search).has('folder')) (window as any).showDirectoryPicker = mine;
const notices: (string | null)[] = [], seen: { ms: number; file: number }[] = []; let pressed = 0;
const cg = await startCallGuard({
  backup: 'remind', name: 'cut', onBackup: (a) => { notices.push(a?.code ?? null); }, indexerUri: `${location.origin}/graphql`, lang: 'en', providers: {
    config: { networkId: 'undeployed' }, walletProvider: { getCoinPublicKey: () => 'c0'.repeat(32) }, publicDataProvider: { queryContractState: async () => ({}) },
    midnightProvider: { submitTx: async (t: any) => { seen.push({ ms: Math.round(performance.now() - pressed), file: (await inFile()).length }); await post('/submit', { id: t.id }); return t.id; } },
  },
}, {
  sdk: sdk as any, timing: { pollMs: 50 }, ...(new URLSearchParams(location.search).get('copies') === 'no' ? { copies: none } : {}),
  find: async (_p: any, o: any) => ({ era: 'v9', compiledContract: o.compiledContract, contractAddress: o.contractAddress, callTx: { vote: async () => { throw new Error('unguarded'); } }, deployTxData: { era: 'v9', private: {}, public: { contractAddress: o.contractAddress } } }),
});
let c: any;
(window as any).t = {
  ready: true, events: () => events, notices: () => notices, seen: () => seen, inFile,
  keep: async () => { const r = await cg.setUpBackup({ with: 'window' }); return { ok: r.ok, code: r.ok ? r.code : null, advice: r.advice.code }; }, auto: () => cg.autoBackup(),
  restore: async (file: string | null, code: string) => (await cg.restoreBackup(file, code)).advice.code,
  files, write: async (name: string, x: string) => { const w = await (await (await mine()).getFileHandle(name, { create: true })).createWritable(); await w.write(x); await w.close(); },
  gone: async () => (await navigator.storage.getDirectory()).removeEntry('backups', { recursive: true }),
  begin: async () => { const j = await cg.joinAsNew(spec, { votes: 0n, secret: hex() }); if (!j.ok) throw j.error; c = j.contract; return true; },
  /** true: the person was told that it is on chain and saved. */
  vote: async (n: number) => { pressed = performance.now(); c ??= ((await cg.join(spec)) as any).contract; const r = await c.callTx.vote(n); return r.ok; },
  held: async () => { const j = await cg.join(spec); return { ok: j.ok, code: j.ok ? null : j.advice.code, votes: j.ok ? Number(((await cg.vault.open(spec.contractAddress, 'me')) as any).votes) : null }; },
};
