// Does the ledger let a second transaction carry the SAME contract deployment (same ContractDeploy, so the same address)?
// deploy() leans on the answer when a deployment the wallet refused is pressed again (INVARIANTS I73).
//
//   APPS=<folder with board/, test/devnet/board.compact compiled> node test/devnet/deploy-same.ts [--rounds 3] [--log FILE]
//   env: SEED_NO (default 2), INDEXER, NODE_URL, PROOF as test/devnet/wider.ts. It starts no devnet.
//
//   after    the first is in a block, then the second is balanced and sent
//   at once  both are balanced, then both are handed to the node together
// The second transaction is a new one: a new intent (new TTL) around the deployment read out of the first one's finished bytes
// (sameDeploy, start/again.ts), balanced by itself. Then through deploy() itself, with a wallet that says "refused" and keeps the bytes:
//   refused  deploy() refused, pressed again and done; then the kept bytes are handed to the node: one contract, its key is on the device
//   control  the same, but another signing key is asked for the second time (so another contract): two contracts
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { MemoryLevel } from 'memory-level';
import WebSocket from 'ws';
import { sameDeploy } from '../../start/again.ts';
import { startCallGuard } from '../../start/index.ts';
import { MemoryJournalStore } from '../../src/browser.ts';
import { nodeLiveness } from '../../src/index.ts';
import { memoryLocks } from '../../vault/index.ts';
import { onlyBalances } from '../../src/providers.ts';

(globalThis as any).WebSocket ??= WebSocket;
const E = process.env, DIR = path.join(E.APPS ?? '', 'board');
const INDEXER = E.INDEXER ?? 'http://127.0.0.1:8088/api/v4/graphql', INDEXER_WS = `${INDEXER.replace(/^http/, 'ws')}/ws`, NODE_URL = E.NODE_URL ?? 'http://127.0.0.1:9944', PROOF = E.PROOF ?? 'http://127.0.0.1:6300';
const opt = (n: string) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : undefined; };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const t0 = performance.now(), out: string[] = [], file = opt('--log');
const log = (s: string) => { const l = `${((performance.now() - t0) / 1000).toFixed(1).padStart(6)}s ${s}`; out.push(l); console.log(l); if (file) fs.writeFileSync(file, `${out.join('\n')}\n`); };
const [{ NodeZkConfigProvider }, { httpClientProofProvider }, { CompiledContract }, { createUnprovenDeployTx }, { MidnightWalletProvider }, { Transaction, signatureVerifyingKey, sampleSigningKey }, { default: pino }, { indexerPublicDataProvider }, { ContractState }] = await Promise.all([import('@midnightntwrk/midnight-js-node-zk-config-provider'), import('@midnightntwrk/midnight-js-http-client-proof-provider'),
  import('@midnightntwrk/midnight-js-protocol/v9/compact-js'), import('@midnightntwrk/midnight-js-contracts'), import('@midnightntwrk/testkit-js'), import('@midnightntwrk/ledger-v9'), import('pino'), import('@midnightntwrk/midnight-js-indexer-public-data-provider'), import('@midnightntwrk/midnight-js-protocol/v9/compact-runtime')]) as any[];
const gql = async (query: string): Promise<any> => ((await (await fetch(INDEXER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }) })).json()) as any).data;
const app: any = await import(pathToFileURL(path.join(DIR, 'contract', 'index.js')).href), zk = new NodeZkConfigProvider(DIR), proof: any = httpClientProofProvider(PROOF, zk);
const compiledContract = CompiledContract.make('board', app.Contract).pipe(CompiledContract.withVacantWitnesses, CompiledContract.withCompiledFileAssets(DIR));
const w: any = await MidnightWalletProvider.build(pino({ level: 'silent' }), { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: INDEXER, indexerWS: INDEXER_WS, node: NODE_URL, nodeWS: NODE_URL.replace(/^http/, 'ws'), proofServer: PROOF, faucet: undefined }, '0'.repeat(63) + (E.SEED_NO ?? '2'));
await w.start(true); log(`wallet: ready, seed ${E.SEED_NO ?? '2'}`);
const providers = { zkConfigProvider: zk, walletProvider: w, midnightProvider: w, config: { networkId: 'undeployed', ttlSeconds: 600 } };
const ready = async (unproven: any) => { const tx = await w.balanceTx(await proof.proveTx(unproven)); return { tx, ids: [...tx.deserialize({ v9: Transaction }).identifiers()].map(String) }; };
const errorText = (e: any) => { const l: string[] = []; for (let x = e, i = 0; x && i < 6; x = x.cause, i++) l.push(String(x.message ?? x).replace(/\s+/g, ' ')); return l.join(' <- ').slice(0, 400); };
const send = (x: any) => Promise.resolve(w.submitTx(x.tx)).then(() => 'accepted', (e: any) => `refused: ${errorText(e)}`);
/** Every result the chain shows for these ids. */
const seen = async (ids: string[]) => { const l = new Set<string>(); for (const id of ids) for (const t of (await gql(`{ transactions(offset: { identifier: "${id}" }) { hash block { height } ... on RegularTransaction { transactionResult { status } } } }`)).transactions ?? []) l.add(`${t.transactionResult.status} in block ${t.block.height}`); return [...l]; };
let bad = 0;
const rounds = Number(opt('--rounds') ?? 3), tally: Record<string, number[]> = {};
const report = (what: string, i: number, ok: boolean, contracts: number, line: string) => { if (!ok) bad++; (tally[what] ??= []).push(contracts); log(`${ok ? 'PASS' : 'FAIL'} ${what} ${i}: ${line}`); };
for (let i = 1; i <= rounds; i++) for (const how of ['after', 'at once']) {
  const make = () => createUnprovenDeployTx(providers as any, { compiledContract }), made = await make(), address = made.public.contractAddress;
  const a = await ready(made.private.unprovenTx), two: any = await sameDeploy(a.tx, address, (await make()).private.unprovenTx, 'undeployed'); if (!two) throw new Error('sameDeploy() gave nothing');
  const carried = [...two.deserialize({ v9: Transaction }).intents.values()].flatMap((x: any) => x.actions).map((x: any) => String(x.address)).join(); let said: string[], b: any;
  if (how === 'after') { said = [await send(a)]; for (let k = 0; k < 30 && !(await seen(a.ids)).length; k++) await sleep(1_000); b = await ready(two); said.push(await send(b)); }
  else { b = await ready(two); said = await Promise.all([send(a), send(b)]); }
  await sleep(25_000);
  const on = [await seen(a.ids), await seen(b.ids)], landed = on.flat().filter((x) => x.startsWith('SUCCESS')).length;
  report(how, i, carried === address && landed === 1, landed, `address ${address.slice(0, 12)}, the second carries ${carried === address ? 'the same' : 'ANOTHER'}; ids in common ${b.ids.filter((x: string) => a.ids.includes(x)).length} | 1st ${said[0]}; on chain: ${on[0].join(', ') || 'nothing'} | 2nd ${said[1]}; on chain: ${on[1].join(', ') || 'nothing'}`);
}
const pdp = indexerPublicDataProvider(INDEXER, INDEXER_WS);
for (let i = 1; i <= rounds; i++) for (const how of ['refused', 'control']) {
  let refuse = true; const kept: any[] = [], hands: any[] = [];
  const wallet = { supportedEras: ['v9'], getCoinPublicKey: () => w.getCoinPublicKey(), getEncryptionPublicKey: () => w.getEncryptionPublicKey(), balanceTx: onlyBalances((tx: any, ttl?: Date) => w.balanceTx(tx, ttl)),
    submitTx: async (tx: any) => { hands.push(tx); if (refuse) { kept.push(tx); throw Object.assign(new Error('user rejected the transaction'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'user' }); } return w.submitTx(tx); } };
  const cg = await startCallGuard({ backup: 'remind', providers: { ...providers, publicDataProvider: pdp, proofProvider: proof, walletProvider: wallet, midnightProvider: wallet }, name: 'deploy-same', indexerUri: INDEXER, lang: 'en' },
    { journal: new MemoryJournalStore(), deployJournal: new MemoryJournalStore(), liveness: nodeLiveness(), locks: memoryLocks(), password: () => 'Device-Store-Pass#2026!x', levelFactory: ((l) => () => l)(new MemoryLevel<string, string>()) });
  const spec = { compiledContract, kind: 'board' }, first: any = await cg.deploy(spec); refuse = false; const t = performance.now();
  const second: any = await cg.deploy(how === 'control' ? { ...spec, signingKey: sampleSigningKey('schnorr') } : spec), s = Math.round((performance.now() - t) / 1000);
  const late = await send({ tx: kept[0] }); await sleep(25_000); const rows = await cg.recover();
  const addresses = [...new Set(hands.flatMap((x) => [...x.deserialize({ v9: Transaction }).intents.values()].flatMap((y: any) => y.actions)).filter((x: any) => x.initialState !== undefined && x.address !== undefined).map((x: any) => String(x.address)))];
  let contracts = 0; for (const x of addresses) if (await pdp.queryContractState(x)) contracts++;
  const state: any = second.contractAddress && await pdp.queryContractState(second.contractAddress), key = second.contractAddress && await cg.vault.getSigningKey(second.contractAddress);
  const its = !!state && state.contractState.deserialize({ v9: ContractState }).maintenanceAuthority.committee.some((k: unknown) => JSON.stringify(k) === JSON.stringify(signatureVerifyingKey(key as any)));
  const c: any = second.ok ? await second.contract.callTx.post(7n) : second;
  const ok = first.advice?.code === 'wallet-refused' && second.ok && its && c.ok && contracts === (how === 'control' ? 2 : 1) && (how === 'control' || rows.length === 0);
  report(how, i, ok, contracts, `${first.advice?.code}; pressed again: ${second.ok ? 'ok' : second.advice.code} in ${s} s; the kept bytes: ${late.slice(0, 120)} | transactions ${hands.length}, contracts on chain ${contracts}; the key on the device is the contract's: ${its}; a call: ${c.ok ? 'ok' : c.advice.code}; left to say: ${rows.map((r) => r.advice.code).join() || 'nothing'}`);
  cg.stop();
}
for (const [k, v] of Object.entries(tally)) log(`${k}: contracts per round ${v.join(' ')}`);
log(`the same deployment in two transactions: ${bad} round(s) not as expected`);
process.exit(bad ? 1 : 0);
