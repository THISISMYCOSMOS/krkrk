// The devnet is thrown away and made new (docker compose down and up) while a request is under way: I14, I48. The genesis stays the same, block 1 does not. Real node, indexer, proof server and wallet.
//
//   node test/measure/lace.ts devnet; node test/devnet/newchain.ts [--rounds 3] [--log test/logs/newchain-<date>.txt]
//   env: APPS (a folder with receipt/, as test/devnet/wider.ts has it), SEED_NO. It throws the devnet of test/measure/lace.ts away (19944, 18088, 16300) and never touches another one; Lace and the
//        test wallet that were on it are of no use afterwards (node test/measure/lace.ts down).
//
//   proof    the new chain comes while the proof is made            wallet   it comes while the wallet has the transaction (its window is open)
//
// Before: one call is done, so the store knows its network. Then a call is held at that point, the chain is replaced, and it goes on. Right: nothing of it is on the new chain, the state on the device is
// still that of the one call, the press ends with a sentence and not with ok, and the page that is loaded again says that this data is of another network, and changes nothing. In `proof` nothing is handed
// over either. In `wallet` the finished bytes still go to the wallet: the network is asked before a request is built (I48) and not once more before the hand-over; they spend coins of a chain that is gone.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { MemoryLevel } from 'memory-level';
import WebSocket from 'ws';
import { startCallGuard } from '../../start/index.ts';
import { MemoryJournalStore } from '../../src/browser.ts';
import { nodeLiveness } from '../../src/index.ts';
import { memoryLocks } from '../../vault/index.ts';
import { devnetUp } from '../measure/lace.ts';

(globalThis as any).WebSocket ??= WebSocket;
const E = process.env, APPS = E.APPS ?? '', DN = path.join(E.MEASURE_WORK ?? '/home/user/measure-work', 'lace'), INDEXER = 'http://127.0.0.1:18088/api/v4/graphql', INDEXER_WS = 'ws://127.0.0.1:18088/api/v4/graphql/ws', NODE_URL = 'http://127.0.0.1:19944', PROOF = 'http://127.0.0.1:16300';
const opt = (n: string) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : undefined; }, sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const t0 = performance.now(), out: string[] = [], file = opt('--log'), log = (...a: unknown[]) => { const l = `${((performance.now() - t0) / 1000).toFixed(1).padStart(6)}s ${a.join(' ')}`; out.push(l); console.log(l); if (file) fs.writeFileSync(file, `${out.join('\n')}\n`); };
if (!fs.existsSync(path.join(APPS, 'receipt/contract/index.js'))) { console.error('APPS: compile test/devnet/receipt.compact to APPS/receipt'); process.exit(2); }
// a wallet whose chain is gone goes on asking for it: that is not this script's end
process.on('unhandledRejection', (e: any) => log(`(the test wallet: ${String(e?.message ?? e).split('\n')[0].slice(0, 120)})`)); process.on('uncaughtException', (e: any) => log(`(the test wallet: ${String(e?.message ?? e).split('\n')[0].slice(0, 120)})`));
const [{ indexerPublicDataProvider }, { NodeZkConfigProvider }, { httpClientProofProvider }, { CompiledContract }, { deployContract }, { MidnightWalletProvider }, { default: pino }] = await Promise.all([import('@midnightntwrk/midnight-js-indexer-public-data-provider'), import('@midnightntwrk/midnight-js-node-zk-config-provider'),
  import('@midnightntwrk/midnight-js-http-client-proof-provider'), import('@midnightntwrk/midnight-js-protocol/v9/compact-js'), import('@midnightntwrk/midnight-js-contracts'), import('@midnightntwrk/testkit-js'), import('pino')]) as any[];
const dir = path.join(APPS, 'receipt'), app = await import(pathToFileURL(path.join(dir, 'contract/index.js')).href) as any, zk = new NodeZkConfigProvider(dir);
const contract = CompiledContract.make('receipt', app.Contract).pipe(CompiledContract.withWitnesses({ bump: ({ privateState }: any) => [{ steps: privateState.steps + 1 }, BigInt(privateState.steps + 1)] }), CompiledContract.withCompiledFileAssets(dir));
const ask = async (q: string): Promise<any> => ((await (await fetch(INDEXER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: q }) })).json()) as any).data, hashAt = async (height: number): Promise<string> => { for (let i = 0; ; i++) { const h = (await ask(`{ block(offset: { height: ${height} }) { hash } }`).catch(() => null))?.block?.hash; if (h) return String(h); if (i > 90) throw new Error(`no block ${height}`); await sleep(1_000); } }, ids = async () => [await hashAt(0), await hashAt(1)];
async function newChain(): Promise<void> {
  for (const n of ['proof', 'indexer', 'node']) try { process.kill(-Number(fs.readFileSync(path.join(DN, 'dn', `${n}.pid`), 'utf8')), 'SIGKILL'); } catch { /* gone */ }
  for (let i = 0; i < 40; i++) { if (!await fetch(NODE_URL).then(() => true, () => false)) break; await sleep(250); } await devnetUp();
}
try {
const rounds = Number(opt('--rounds') ?? 3), sum: Record<string, number> = { rounds: 0, handed: 0, onNewChain: 0, changed: 0, wrong: 0 };
for (let i = 1; i <= rounds; i++) for (const scene of ['proof', 'wallet']) {
  const real: any = await MidnightWalletProvider.build(pino({ level: 'silent' }), { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: INDEXER, indexerWS: INDEXER_WS, node: NODE_URL, nodeWS: NODE_URL.replace(/^http/, 'ws'), proofServer: PROOF, faucet: undefined }, '0'.repeat(63) + (E.SEED_NO ?? '2')); await real.start(true);
  let hold = false, stuck = () => {}, go = () => {}; const held = new Promise<void>((r) => { stuck = r; }), gate = new Promise<void>((r) => { go = r; }), hands: string[] = [];
  const late = async <T>(which: string, v: Promise<T>) => { const x = await v; if (hold && which === scene) { hold = false; stuck(); await gate; } return x; }, prover: any = httpClientProofProvider(PROOF, zk), pdp = indexerPublicDataProvider(INDEXER, INDEXER_WS);
  const w = { supportedEras: ['v9'], getCoinPublicKey: () => real.getCoinPublicKey(), getEncryptionPublicKey: () => real.getEncryptionPublicKey(), balanceTx: (tx: any, ttl?: Date) => late('wallet', real.balanceTx(tx, ttl)), submitTx: (tx: any) => { hands.push(createHash('sha256').update(tx.serialize()).digest('hex')); return real.submitTx(tx); } };
  const providers = { zkConfigProvider: zk, publicDataProvider: pdp, proofProvider: Object.assign(Object.create(prover), { proveTx: (...a: any[]) => late('proof', prover.proveTx(...a)) }), walletProvider: w, midnightProvider: w, config: { networkId: 'undeployed', ttlSeconds: 600 } };
  const db = new MemoryLevel<string, string>(), journal = new MemoryJournalStore(), locks = memoryLocks(), page = () => startCallGuard({ backup: 'remind', providers, name: 'newchain', indexerUri: INDEXER, lang: 'en' } as any, { journal, liveness: nodeLiveness(), locks, password: () => 'Device-Store-Pass#2026!x', levelFactory: () => db, timing: { waitMs: 60_000 } } as any);
  const cg = await page(), d: any = await (deployContract as any)(cg.providers, { compiledContract: contract, privateStateId: 'me', initialPrivateState: { steps: 0 } }), at = d.deployTxData.public.contractAddress as string; for (let k = 0; k < 40; k++) { if (await pdp.queryContractState(at)) break; await sleep(1_000); }
  const j: any = await cg.join({ contractAddress: at, privateStateId: 'me', compiledContract: contract }); if (!j.ok) throw new Error(j.advice.text); const r0: any = await j.contract.callTx.buy(1n); if (!r0.ok) throw new Error(r0.advice.text); const before = hands.length, was = await ids();
  const rows = async () => { for (let k = 0; ; k++) try { const l: string[] = []; if (db.status !== 'open') await db.open(); for await (const [a, b] of db.iterator()) l.push(`${a} ${b}`); return l.sort().join('\n'); } catch (e) { if (k > 50) throw e; await sleep(20); } };
  hold = true; const press = j.contract.callTx.buy(2n) as Promise<any>; await held; const t = performance.now(); await newChain(); const now = await ids(), t1 = performance.now(); go();
  const r = await Promise.race([press, sleep(150_000).then(() => null)]), took = ((performance.now() - t1) / 1000).toFixed(1), state = (await cg.vault.forContract(at).get('me') as any)?.steps; await sleep(3_000); const kept = await rows(), entries = (await cg.guard.pending()).entries.length; cg.stop();
  const again: any = await page().catch((e) => e), said: any = again?.advice ? { advice: again.advice } : await again.join({ contractAddress: at, privateStateId: 'me', compiledContract: contract }); await sleep(1_000); again?.stop?.(); const same = await rows() === kept, handed = hands.length - before;
  const there = await pdp.queryContractState(at).catch(() => null) !== null; const ok = was[0] === now[0] && was[1] !== now[1] && (scene === 'wallet' || handed === 0) && !there && state === 1 && r !== null && !r.ok && !!r.advice?.text && !said.ok && same; sum.rounds++; sum.handed += handed; if (there) sum.onNewChain++; if (!same || state !== 1) sum.changed++; if (!ok) sum.wrong++;
  log(`${ok ? 'PASS' : 'FAIL'} ${scene} ${i}: new chain in ${((t1 - t) / 1000).toFixed(0)} s, genesis ${was[0] === now[0] ? 'the same' : 'ANOTHER'}, block 1 ${was[1].slice(0, 8)} -> ${now[1].slice(0, 8)}; handed over ${handed}, on the new chain ${there ? 'IT IS THERE' : 'nothing'}, state on the device ${state}, open entries ${entries}`);
  log(`     the press, ${took} s later: ${r ? (r.ok ? 'ok' : `${r.status} ${r.advice.code} | ${r.advice.text}`) : 'no answer in 150 s'}`); log(`     loaded again: ${said.ok ? 'ok' : `${said.advice.code} | ${said.advice.text}`}; the store ${same ? 'as it was' : 'CHANGED'}`);
  void real.stop?.().catch?.(() => {});
}
log(`= ${JSON.stringify(sum)}`); process.exit(sum.wrong ? 1 : 0);
} catch (e) { log(`it did not come to its end: ${String((e as any)?.stack ?? e).slice(0, 600)}`); process.exit(2); }
