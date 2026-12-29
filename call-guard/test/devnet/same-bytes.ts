// M7 on a real devnet: can the same bytes land again after the chain recorded them as only partly successful (FailFallible), and does the node ever
// record a transaction as FailEntirely?
//
//   APPS=<folder> node test/devnet/same-bytes.ts [--rounds 3] [--log test/logs/same-bytes-devnet.txt]      (contracts and env as test/devnet/partly.ts)
//
//   partly  two calls from one state, both in one block: the second is FailFallible. Its bytes are given to the node again, straight by RPC, for 90 s
//   whole   the same for a call that landed whole, to compare
//   first   two transactions that spend the same DUST coin, given to the node at the same moment: they collide in the part that every transaction must
//           pass (guaranteed). Is the loser in a block as FAILURE? (3 of 3: no. The node leaves it out of every block and refuses it from then on: 196)
//           Only with --only first
//   booked  (B8) a transaction is balanced and never handed to the node: how long does the wallet SDK keep its DUST booked? It watches the wallet's own
//           DustWalletState.pendingCoins. --ttl seconds is the time of the transaction (Lace gives 3600). Only with --only booked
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
const codeOf = (e: any) => (e === null ? 'accepted' : `${e?.code ?? '?'} ${String(e?.data ?? e?.message ?? e).replace(/^\d+: /, '').slice(0, 40)}`);
const results = async (tx: any): Promise<string[]> => { const id = tx.deserialize({ v9: Transaction }).identifiers()[0]; const r: any = await (await fetch(INDEXER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: 'query ($i: HexEncoded!) { transactions(offset: { identifier: $i }) { block { height } ... on RegularTransaction { transactionResult { status } } } }', variables: { i: id } }) })).json(); return (r.data?.transactions ?? []).map((t: any) => `${t.block.height}:${t.transactionResult?.status}`); };
/** The same bytes to the node every 3 s: each answer it gives, in order, with how often. */
const again = async (tx: any, s: number) => { const said: [string, number][] = []; for (const end = Date.now() + s * 1000; Date.now() < end; await sleep(3000)) { const c = codeOf(await raw(tx)); if (said.at(-1)?.[0] === c) said.at(-1)![1]++; else said.push([c, 1]); } const sum: Record<string, number> = {}; for (const [c, n] of said) sum[c] = (sum[c] ?? 0) + n; return sum; };
if (opt('--only') === 'first') { // (a second wallet of the same seed: it knows nothing of what the first one spends)
  const twin: any = await MidnightWalletProvider.build(pino({ level: 'silent' }), { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: INDEXER, indexerWS: INDEXER_WS, node: NODE_URL, nodeWS: NODE_URL.replace(/^http/, 'ws'), proofServer: PROOF, faucet: undefined }, '0'.repeat(63) + (E.SEED_NO ?? '3')); await twin.start(true);
  const { createUnprovenCallTx }: any = await import('@midnightntwrk/midnight-js-contracts'), dustOf = (tx: any) => [...tx.deserialize({ v9: Transaction }).intents.values()].flatMap((x: any) => (x.dustActions?.spends ?? []).map((s: any) => String(s.oldNullifier)));
  for (let i = 1; i <= rounds; i++) {
    const c = [await device(), await device()], txs: any[] = [];
    for (const [k, w] of [real, twin].entries()) { const store = c[k].cg.vault.forContract(c[k].at), un = await createUnprovenCallTx({ ...providers, privateStateProvider: { get: async () => ({ steps: 0 }), set: async () => {}, setContractAddress() {}, getSigningKey: async () => null, setSigningKey: async () => {}, forContract() { return this; } } }, { compiledContract, contractAddress: c[k].at, circuitId: 'whole', privateStateId: 'me', args: [globalThis.crypto.getRandomValues(new Uint8Array(32))] }); void store; txs.push(await w.balanceTx(await prover.proveTx(un.private.unprovenTx))); }
    const same = dustOf(txs[0]).filter((x) => dustOf(txs[1]).includes(x)).length, said = await Promise.all(txs.map(raw)); await sleep(45_000); const was = await Promise.all(txs.map(results)), late = await Promise.all(txs.map(raw));
    report('first', i, same > 0 && was.filter((x) => x.length === 1).length === 1, `${same} DUST coin(s) in both; the node said ${said.map(codeOf).join(' and ')}; in blocks after 45 s: ${JSON.stringify(was)}; given again: ${late.map(codeOf).join(' and ')}`);
    for (const x of c) x.cg.stop();
  }
  log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
}
if (opt('--only') === 'booked') {
  const { createUnprovenCallTx }: any = await import('@midnightntwrk/midnight-js-contracts'), { firstValueFrom }: any = await import('rxjs'), TTL = Number(opt('--ttl') ?? 150), c = await device();
  const dust = async () => { const s: any = await firstValueFrom(real.wallet.state()); return { booked: s.dust.pendingCoins.length, free: s.dust.availableCoins.length }; };
  for (let i = 1; i <= rounds; i++) {
    const un = await createUnprovenCallTx({ ...providers, config: { networkId: 'undeployed', ttlSeconds: TTL }, privateStateProvider: { get: async () => ({ steps: 0 }), set: async () => {}, setContractAddress() {}, getSigningKey: async () => null, setSigningKey: async () => {}, forContract() { return this; } } }, { compiledContract, contractAddress: c.at, circuitId: 'whole', privateStateId: 'me', args: [globalThis.crypto.getRandomValues(new Uint8Array(32))] });
    const proven = await prover.proveTx(un.private.unprovenTx), was = await dust(), till = Date.now() + TTL * 1000; await real.balanceTx(proven, new Date(till)); let d = await dust(); log(`balanced, not handed over: ${JSON.stringify(was)} -> ${JSON.stringify(d)}`);
    const end = Date.now() + 480_000 / rounds; while (d.booked > was.booked && Date.now() < end) { await sleep(1000); d = await dust(); }
    report('booked', i, true, d.booked > was.booked ? `still booked ${Math.round((Date.now() - till) / 1000)} s after the end of its time (${TTL} s)` : `free again ${Math.round((Date.now() - till) / 1000)} s after the end of its time (${TTL} s)`);
  }
  process.exit(0);
}
for (let i = 1; i <= rounds; i++) {
  const a = await device(), b = await device(a.at), ready: any[] = []; let go!: () => void; const both = new Promise<void>((r) => { go = r; });
  submit = async (tx) => { ready.push(tx); if (ready.length === 2) go(); await both; return real.submitTx(tx); };
  await Promise.all([a.press('split'), b.press('split')]); submit = (tx) => real.submitTx(tx); await sleep(6000);
  const before = await chain(a.at), was = await Promise.all(ready.map(results)), lost = was.findIndex((x) => x[0]?.endsWith('PARTIAL_SUCCESS')), won = 1 - lost;
  if (lost < 0) { report('partly', i, false, `neither is partial: ${JSON.stringify(was)}`); continue; }
  const [p, w] = await Promise.all([again(ready[lost], 90), sleep(1000).then(() => again(ready[won], 90))]), after = await chain(a.at), now = await Promise.all(ready.map(results));
  report('partly', i, now[lost].length === 1 && JSON.stringify(before) === JSON.stringify(after), `was ${was[lost]}; the same bytes again for 90 s: ${JSON.stringify(p)}; now ${now[lost]}; chain ${JSON.stringify(before)} -> ${JSON.stringify(after)}`);
  report('whole', i, now[won].length === 1, `was ${was[won]}; the same bytes again for 90 s: ${JSON.stringify(w)}; now ${now[won]}`);
  a.cg.stop(); b.cg.stop();
}
log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
