// replaceAuthority() on a real devnet (INVARIANTS I100-I103): the maintenance signing key of a contract replaced, and that cut off.
//
//   APPS=<folder with board/, compiled, where node finds this package's node_modules> \
//     node test/devnet/authority.ts [--rounds 3] [--log test/logs/devnet-authority.txt]
//   env: SEED_NO (default 2), INDEXER, NODE_URL, PROOF as test/devnet/wider.ts. It starts no devnet.
//
// Every round has a contract of its own. The page "is gone" = its wallet call never answers, the session is stopped and what
// it would still write is ignored; then a new session on the same storage.
//   plain    midnight-js alone, gone after the hand-over: which key does the device hold, and does the contract take it?
//   normal   replaceAuthority(), then once more: the second one is signed with the key of the first, so the chain itself checks it
//   cut      replaceAuthority(), gone after the hand-over; opened again; then once more, as above
//   device   as cut, but a backup made in between is restored on an empty device, which goes on
//   refused  the wallet relays it and then says it refused; pressed again only if the answer is not "replaced": once, not twice?
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { MemoryLevel } from 'memory-level';
import WebSocket from 'ws';
import { MemoryJournalStore } from '../../src/browser.ts';
import { isolatedLocks } from '../../vault/locks.ts';
import { pageLiveness } from '../deploy.fixture.ts';
import { startCallGuard } from '../../start/index.ts';
import { authorityTools } from '../../start/authority.ts';
import { onlyBalances } from '../../src/providers.ts';

(globalThis as any).WebSocket ??= WebSocket;
const E = process.env, DIR = path.join(E.APPS ?? '', 'board');
const INDEXER = E.INDEXER ?? 'http://127.0.0.1:8088/api/v4/graphql', INDEXER_WS = `${INDEXER.replace(/^http/, 'ws')}/ws`, NODE_URL = E.NODE_URL ?? 'http://127.0.0.1:9944', PROOF = E.PROOF ?? 'http://127.0.0.1:6300';
const opt = (n: string) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : undefined; };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const t0 = performance.now(), out: string[] = [], file = opt('--log');
const log = (s: string) => { const l = `${((performance.now() - t0) / 1000).toFixed(1).padStart(6)}s ${s}`; out.push(l); console.log(l); if (file) fs.writeFileSync(file, `${out.join('\n')}\n`); };
const [{ indexerPublicDataProvider }, { NodeZkConfigProvider }, { httpClientProofProvider }, { CompiledContract }, { ContractState }, { MidnightWalletProvider }, { default: pino }] = await Promise.all([import('@midnightntwrk/midnight-js-indexer-public-data-provider'), import('@midnightntwrk/midnight-js-node-zk-config-provider'),
  import('@midnightntwrk/midnight-js-http-client-proof-provider'), import('@midnightntwrk/midnight-js-protocol/v9/compact-js'), import('@midnightntwrk/midnight-js-protocol/v9/compact-runtime'), import('@midnightntwrk/testkit-js'), import('pino')]) as any[];
const app: any = await import(pathToFileURL(path.join(DIR, 'contract', 'index.js')).href), zk = new NodeZkConfigProvider(DIR), pdp = indexerPublicDataProvider(INDEXER, INDEXER_WS), prover: any = httpClientProofProvider(PROOF, zk);
const compiledContract = CompiledContract.make('board', app.Contract).pipe(CompiledContract.withVacantWitnesses, CompiledContract.withCompiledFileAssets(DIR));
const real: any = await MidnightWalletProvider.build(pino({ level: 'silent' }), { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: INDEXER, indexerWS: INDEXER_WS, node: NODE_URL, nodeWS: NODE_URL.replace(/^http/, 'ws'), proofServer: PROOF, faucet: undefined }, '0'.repeat(63) + (E.SEED_NO ?? '2'));
await real.start(true); log(`wallet: ready, seed ${E.SEED_NO ?? '2'}`);

const { submitReplaceAuthorityTx } = await import('@midnightntwrk/midnight-js-contracts') as any;
const tools = authorityTools(() => pdp), rounds = Number(opt('--rounds') ?? 3);
let handed = 0, bad = 0, plan: 'answers' | 'gone' | 'relays, says no' = 'answers', gone = () => {};
const wallet = { supportedEras: ['v9'], getCoinPublicKey: () => real.getCoinPublicKey(), getEncryptionPublicKey: () => real.getEncryptionPublicKey(), balanceTx: onlyBalances((tx: any, ttl?: Date) => real.balanceTx(tx, ttl)),
  submitTx: async (tx: any) => { handed++; const how = plan; const id = await real.submitTx(tx); if (how === 'gone') { gone(); await new Promise(() => {}); } if (how === 'relays, says no') throw Object.assign(new Error('the user rejected it'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'user' }); return id; } };
const providers = { zkConfigProvider: zk, publicDataProvider: pdp, proofProvider: prover, walletProvider: wallet, midnightProvider: wallet, config: { networkId: 'undeployed', ttlSeconds: 600 } };
function device() {
  const db = new MemoryLevel<string, string>(), locks = isolatedLocks(), journal = new MemoryJournalStore(), deployJournal = new MemoryJournalStore();
  return () => startCallGuard({ backup: 'remind', providers, name: 'authority-dev', indexerUri: INDEXER, lang: 'en' }, { journal, deployJournal, liveness: pageLiveness(locks), locks, password: () => 'Device-Store-Pass#2026!x', levelFactory: () => db });
}
const says = (r: any) => (r.ok ? 'ok' : `${r.status}/${r.advice.code}`) + ((r as any).error ? ` (${String((r as any).error?.message).slice(0, 160)})` : '');
const holds = async (s: any, a: string) => { const k = await s.vault.getSigningKey(a), now = await tools.now(a); return { ours: !!k && now.keys.includes(await tools.nameOf(k)), counter: Number(now.counter) }; };
const report = (what: string, i: number, ok: boolean, line: string) => { if (!ok) bad++; log(`${ok ? 'PASS' : 'FAIL'} ${what} ${i}: ${line}`); };
const until = async (f: () => Promise<boolean>, ms = 120_000) => { for (const end = performance.now() + ms; performance.now() < end; await sleep(1000)) if (await f()) return true; return false; };

for (let i = 1; i <= rounds; i++) {
  const open = device(), s = await open(), made = async () => { plan = 'answers'; const d: any = await s.deploy({ compiledContract, kind: 'board' }); if (!d.ok) throw new Error(says(d)); return d.contractAddress as string; };
  const again = async (x: any, a: string) => { plan = 'answers'; const r = await x.replaceAuthority({ contractAddress: a, compiledContract }), h = await holds(x, a); return { r, h }; };
  const cut = async (a: string) => { const left = new Promise<void>((r) => { gone = r; }); plan = 'gone'; void s.replaceAuthority({ contractAddress: a, compiledContract }); await left; };
  { // plain
    const a = await made(); let key: any = await s.vault.getSigningKey(a as any), dead = false; const left = new Promise<void>((r) => { gone = r; }); plan = 'gone';
    void submitReplaceAuthorityTx({ ...providers, privateStateProvider: { getSigningKey: async () => key, setSigningKey: async (_: string, k: any) => { if (!dead) key = k; } } }, compiledContract, a)(await tools.draw()).catch(() => {}); await left; dead = true;
    const landed = await until(async () => (await tools.now(a)).counter === 1n), now = await tools.now(a); report('plain', i, landed && !now.keys.includes(await tools.nameOf(key)), `replaced on chain: ${landed}; the key the contract takes is on the device: ${now.keys.includes(await tools.nameOf(key))}`);
  }
  { const a = await made(), x = await again(s, a), y = await again(s, a); report('normal', i, x.r.ok && y.r.ok && y.h.ours && y.h.counter === 2, `${says(x.r)}, once more ${says(y.r)}; replaced ${y.h.counter}x; key on the device: ${y.h.ours}`); }
  { const a = await made(); await cut(a); await sleep(500); s.stop(); const t = await open(), first = t.recovered.filter((r) => r.authority).map((r) => r.advice.code).join(); const back = await until(async () => { await t.recover(); return (await holds(t, a)).ours; }), y = await again(t, a);
    report('cut', i, back && y.r.ok && y.h.ours && y.h.counter === 2, `opened again: ${first || 'nothing said'}; key on the device: ${back}; once more ${says(y.r)}; replaced ${y.h.counter}x`); t.stop(); }
  { const u = await open(); plan = 'answers'; const d: any = await u.deploy({ compiledContract, kind: 'board' }), a = d.contractAddress; const left = new Promise<void>((r) => { gone = r; }); plan = 'gone'; void u.replaceAuthority({ contractAddress: a, compiledContract }); await left; const b: any = await u.makeBackup(); u.stop();
    const v = await device()(), r: any = await v.restoreBackup(b.file, b.code), back = await until(async () => { await v.recover(); return (await holds(v, a)).ours; }), y = await again(v, a); report('device', i, r.ok && back && y.r.ok && y.h.counter === 2, `backup ${b.advice.code}, restored on an empty device: ${r.advice.code}; key there: ${back}; once more ${says(y.r)}; replaced ${y.h.counter}x`); v.stop(); }
  { const u = await open(); plan = 'answers'; const d: any = await u.deploy({ compiledContract, kind: 'board' }), a = d.contractAddress; plan = 'relays, says no'; const x: any = await u.replaceAuthority({ contractAddress: a, compiledContract }), y = x.ok ? undefined : await again(u, a); await sleep(20_000); const h = await holds(u, a);
    report('refused', i, (y?.r ?? x).ok && h.ours && h.counter === 1, `the wallet said no, call-guard says ${says(x)}${y ? `, pressed again ${says(y.r)}` : ''}; replaced ${h.counter}x; key on the device: ${h.ours}`); u.stop(); }
}
log(`replaceAuthority() on a devnet: ${bad} round(s) not as expected, ${handed} hand-overs`);
await real.stop?.().catch(() => {}); process.exit(bad ? 1 : 0);
