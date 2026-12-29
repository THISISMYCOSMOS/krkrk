// I150 on a real devnet: two devices press at once from one state and the chain records the second call as FailFallible.
//
//   compact compile test/devnet/partly.compact <APPS>/partly   (node finds this package's node_modules from <APPS>)
//   APPS=<folder> node test/devnet/partly.ts [--rounds 3] [--log test/logs/devnet-partly.txt]
//   env: SEED_NO (default 3), INDEXER, NODE_URL, PROOF as test/devnet/wider.ts. It starts no devnet.
//
//   whole   a circuit without a checkpoint: nothing of the second call is on chain, so the device lets go of it and the next press goes
//   split   a circuit with one: what is before it stays on chain, so call-guard keeps the call for a person
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { MemoryLevel } from 'memory-level';
import WebSocket from 'ws';
import { MemoryJournalStore } from '../../src/browser.ts';
import { isolatedLocks } from '../../vault/locks.ts';
import { pageLiveness } from '../deploy.fixture.ts';
import { startCallGuard } from '../../start/index.ts';
import { onlyBalances } from '../../src/providers.ts';

(globalThis as any).WebSocket ??= WebSocket;
const E = process.env, DIR = path.join(E.APPS ?? '', 'partly');
const INDEXER = E.INDEXER ?? 'http://127.0.0.1:8088/api/v4/graphql', INDEXER_WS = `${INDEXER.replace(/^http/, 'ws')}/ws`, NODE_URL = E.NODE_URL ?? 'http://127.0.0.1:9944', PROOF = E.PROOF ?? 'http://127.0.0.1:6300';
const opt = (n: string) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : undefined; };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const t0 = performance.now(), out: string[] = [], file = opt('--log');
const log = (s: string) => { const l = `${((performance.now() - t0) / 1000).toFixed(1).padStart(6)}s ${s}`; out.push(l); console.log(l); if (file) fs.writeFileSync(file, `${out.join('\n')}\n`); };
const [{ indexerPublicDataProvider }, { NodeZkConfigProvider }, { httpClientProofProvider }, { CompiledContract }, { ContractState }, { MidnightWalletProvider }, { default: pino }] = await Promise.all([import('@midnightntwrk/midnight-js-indexer-public-data-provider'), import('@midnightntwrk/midnight-js-node-zk-config-provider'),
  import('@midnightntwrk/midnight-js-http-client-proof-provider'), import('@midnightntwrk/midnight-js-protocol/v9/compact-js'), import('@midnightntwrk/midnight-js-protocol/v9/compact-runtime'), import('@midnightntwrk/testkit-js'), import('pino')]) as any[];
const app: any = await import(pathToFileURL(path.join(DIR, 'contract', 'index.js')).href), zk = new NodeZkConfigProvider(DIR), pdp = indexerPublicDataProvider(INDEXER, INDEXER_WS), prover: any = httpClientProofProvider(PROOF, zk);
const compiledContract = CompiledContract.make('partly', app.Contract).pipe(CompiledContract.withWitnesses({ step: ({ privateState }: any) => [{ steps: privateState.steps + 1 }, BigInt(privateState.steps)] }), CompiledContract.withCompiledFileAssets(DIR));
const real: any = await MidnightWalletProvider.build(pino({ level: 'silent' }), { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: INDEXER, indexerWS: INDEXER_WS, node: NODE_URL, nodeWS: NODE_URL.replace(/^http/, 'ws'), proofServer: PROOF, faucet: undefined }, '0'.repeat(63) + (E.SEED_NO ?? '3'));
await real.start(true); log(`wallet: ready, seed ${E.SEED_NO ?? '3'}`);


const { ApiPromise, WsProvider } = await import('@polkadot/api') as any, quiet = console.error; console.error = () => {}; // (the RPC library prints every refusal)
const api = await ApiPromise.create({ provider: new WsProvider(NODE_URL.replace(/^http/, 'ws')), noInitWarn: true }); void quiet;
const raw = async (tx: any): Promise<any> => { try { await api.rpc.author.submitExtrinsic(api.tx.midnight.sendMnTransaction(`0x${Buffer.from(tx.serialize()).toString('hex')}`)); return null; } catch (e) { return e; } };

const rounds = Number(opt('--rounds') ?? 3); let bad = 0, submit = (tx: any): Promise<unknown> => real.submitTx(tx);
const wallet = { supportedEras: ['v9'], getCoinPublicKey: () => real.getCoinPublicKey(), getEncryptionPublicKey: () => real.getEncryptionPublicKey(), balanceTx: onlyBalances((tx: any, ttl?: Date) => real.balanceTx(tx, ttl)), submitTx: (tx: any) => submit(tx) };
const providers = { zkConfigProvider: zk, publicDataProvider: pdp, proofProvider: prover, walletProvider: wallet, midnightProvider: wallet, config: { networkId: 'undeployed', ttlSeconds: 600 } };
const { Transaction }: any = await import('@midnightntwrk/ledger-v9');
const chain = async (a: string) => { const l = app.ledger(((await pdp.queryContractState(a)) as any).contractState.deserialize({ v9: ContractState }).data); return { taken: Number(l.taken), begun: Number(l.begun) }; };
const says = (r: any) => (r.ok ? 'ok' : `${r.status}/${r.advice.code}`), report = (what: string, i: number, ok: boolean, line: string) => { if (!ok) bad++; log(`${ok ? 'PASS' : 'FAIL'} ${what} ${i}: ${line}`); };
const shape = (tx: any) => [...tx.deserialize({ v9: Transaction }).intents].map(([id, x]: any) => `${id}[${x.actions.map((a: any) => `${a.guaranteedTranscript ? 'G' : ''}${a.fallibleTranscript ? 'F' : ''}`).join()}]`).join(' ');
const onChain = async (tx: any) => { const id = tx.deserialize({ v9: Transaction }).identifiers()[0]; const r: any = await (await fetch(INDEXER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: 'query ($i: HexEncoded!) { transactions(offset: { identifier: $i }) { block { height } ... on RegularTransaction { transactionResult { status segments { id success } } } } }', variables: { i: id } }) })).json();
  const t = r.data?.transactions?.[0]; return t ? `block ${t.block.height} ${t.transactionResult.status} segments ${JSON.stringify(t.transactionResult.segments)?.replace(/"/g, '')}` : 'not on chain'; };
async function device(a?: string) {
  const db = new MemoryLevel<string, string>(), locks = isolatedLocks();
  const cg = await startCallGuard({ backup: 'remind', providers, name: 'partly-dev', indexerUri: INDEXER, lang: 'en' }, { journal: new MemoryJournalStore(), deployJournal: new MemoryJournalStore(), liveness: pageLiveness(locks), locks, password: () => 'Device-Store-Pass#2026!x', levelFactory: () => db });
  const spec = { privateStateId: 'me', compiledContract }; let c: any;
  if (a) { const j = await cg.joinAsNew({ ...spec, contractAddress: a }, { steps: 0 }); if (!j.ok) throw new Error(j.advice.text); c = j.contract; } else { const d: any = await cg.deploy({ ...spec, initialPrivateState: { steps: 0 } }); if (!d.ok) throw new Error(says(d)); c = d.contract; }
  return { cg, press: (what: string) => c.callTx[what](globalThis.crypto.getRandomValues(new Uint8Array(32))), at: c.contractAddress as string, steps: async () => ((await cg.vault.forContract(c.contractAddress).get('me')) as any).steps as number };
}
for (let i = 1; i <= rounds; i++) for (const what of ['whole', 'split']) {
  const a = await device(), b = await device(a.at), ready: any[] = []; let go!: () => void; const both = new Promise<void>((r) => { go = r; });
  submit = async (tx) => { ready.push(tx); if (ready.length === 2) go(); await both; return real.submitTx(tx); };
  const rs = await Promise.all([a.press(what), b.press(what)]); submit = (tx) => real.submitTx(tx);
  await sleep(8000); for (const tx of ready) log(`     ${what} ${i}: transcripts ${shape(tx)}; ${await onChain(tx)}`);
  const lost = rs[0].ok ? b : a, r = rs.find((x) => !x.ok) as any, c = await chain(a.at), kept = await lost.steps();
  const next: any = await lost.press(what), c2 = await chain(a.at);
  const line = `first ${rs.map(says).join(' and ')}; chain ${JSON.stringify(c)}, device of the lost one ${kept}; next press ${says(next)}, chain ${JSON.stringify(c2)}, device ${await lost.steps()}`;
  if (what === 'whole') report(what, i, !!r && r.advice.code === 'did-not-land' && r.sendAgain && c.taken === 1 && kept === 0 && next.ok && c2.taken === 2 && (await lost.steps()) === 1, line);
  else report(what, i, !!r && r.advice.code === 'partly-landed' && c.taken === 1 && c.begun === 2 && kept === 0 && !next.ok && c2.taken === 1, line);
  a.cg.stop(); b.cg.stop();
}
log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
