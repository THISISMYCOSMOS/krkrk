// The real-Lace checks' helper on a local devnet (test/lace/real/README.md): a funded test wallet (testkit) that funds the Lace wallet,
// deploys the example counter and hands out contract calls that are proved and not balanced yet, for Lace to balance and submit.
//   SEED_NO=2 INDEXER=... NODE_URL=... PROOF=... node test/lace/real/daemon.ts      (port 7799)
import http from 'node:http'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
import WebSocket from 'ws'; import pino from 'pino'; import { firstValueFrom } from 'rxjs';
import { MidnightWalletProvider, syncWallet } from '@midnightntwrk/testkit-js';
import { nativeToken, Transaction } from '@midnightntwrk/ledger-v9';
import { MidnightBech32m, UnshieldedAddress } from '@midnightntwrk/wallet-sdk-address-format';
(globalThis as any).WebSocket ??= WebSocket;
const E = process.env, APP = E.APP ?? '/home/user/t3-work/apps/counter/dist', ZK = path.join(APP, 'managed', 'counter');
const INDEXER = E.INDEXER ?? 'http://127.0.0.1:8088/api/v4/graphql', INDEXER_WS = `${INDEXER.replace(/^http/, 'ws')}/ws`, NODE_URL = E.NODE_URL ?? 'http://127.0.0.1:9944', PROOF = E.PROOF ?? 'http://127.0.0.1:6300';
const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 23), ...a);
const w: any = await MidnightWalletProvider.build(pino({ level: 'warn' }), { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: INDEXER, indexerWS: INDEXER_WS, node: NODE_URL, nodeWS: NODE_URL.replace(/^http/, 'ws'), proofServer: PROOF, faucet: undefined } as any, '0'.repeat(63) + (E.SEED_NO ?? '2'));
await w.start(false); await syncWallet(w.wallet, 2000, 600_000); log('wallet synced');
const [{ indexerPublicDataProvider }, { NodeZkConfigProvider }, { httpClientProofProvider }, { CompiledContract }, MJC, { ContractState }] = await Promise.all([import('@midnightntwrk/midnight-js-indexer-public-data-provider'), import('@midnightntwrk/midnight-js-node-zk-config-provider'),
  import('@midnightntwrk/midnight-js-http-client-proof-provider'), import('@midnightntwrk/midnight-js-protocol/v9/compact-js'), import('@midnightntwrk/midnight-js-contracts'), import('@midnightntwrk/midnight-js-protocol/v9/compact-runtime')]) as any[];
const app: any = await import(pathToFileURL(path.join(APP, 'index.js')).href), zk = new NodeZkConfigProvider(ZK), pdp = indexerPublicDataProvider(INDEXER, INDEXER_WS), proof = httpClientProofProvider(PROOF, zk);
const compiledContract = CompiledContract.make('counter', app.Counter.Contract).pipe(CompiledContract.withWitnesses(app.witnesses), CompiledContract.withCompiledFileAssets(ZK));
const mem = new Map<string, unknown>(), keys = new Map<string, unknown>();
const ps: any = { setContractAddress() {}, async get(k: string) { return mem.get(k) ?? null; }, async set(k: string, v: unknown) { mem.set(k, v); }, async remove(k: string) { mem.delete(k); }, async clear() { mem.clear(); }, async setSigningKey(a: string, k: unknown) { keys.set(a, k); }, async getSigningKey(a: string) { return keys.get(a) ?? null; }, async removeSigningKey() {}, async clearSigningKeys() {}, forContract() { return ps; } };
const providers = { privateStateProvider: ps, zkConfigProvider: zk, publicDataProvider: pdp, proofProvider: proof, walletProvider: w, midnightProvider: w, config: { networkId: 'undeployed', ttlSeconds: 600 } };
let address = E.ADDRESS ?? '';
const gql = async (query: string, variables: object = {}) => { const j: any = await (await fetch(INDEXER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) })).json(); if (j.errors) throw new Error(JSON.stringify(j.errors).slice(0, 200)); return j.data; };
const round = async () => { const r: any = await pdp.queryContractState(address); return r ? Number(app.Counter.ledger(r.contractState.deserialize({ v9: ContractState }).data).round) : 0; };
http.createServer(async (q, r) => {
  r.setHeader('access-control-allow-origin', '*');
  try {
    const u = new URL(q.url!, 'http://x'), p = u.searchParams; let body = ''; for await (const c of q) body += c; let o: unknown;
    if (u.pathname === '/fund') { // NIGHT to an address: the Lace wallet then makes its own DUST from it
      const receiverAddress = MidnightBech32m.parse(p.get('to')!).decode(UnshieldedAddress, 'undeployed' as any);
      const rec = await w.wallet.transferTransaction([{ type: 'unshielded', outputs: [{ type: nativeToken().raw, amount: BigInt(p.get('n') ?? '1000000000'), receiverAddress }] }], { ttl: new Date(Date.now() + 600_000), payFees: true });
      const f = await w.wallet.finalizeRecipe(await w.wallet.signRecipe(rec, (d: any) => w.unshieldedKeystore.signDataAsync(d))); o = { id: await w.wallet.submitTransaction(f) };
    } else if (u.pathname === '/deploy') { const d = await MJC.deployContract(providers, { compiledContract, privateStateId: 'x', initialPrivateState: { privateCounter: 0 } }); address = d.deployTxData.public.contractAddress; o = { address }; }
    else if (u.pathname === '/call') { // one increment(), proved and not balanced: what a DApp gives balanceUnsealedTransaction
      const t = Date.now(), un = await MJC.createUnprovenCallTx(providers, { compiledContract, contractAddress: address, circuitId: 'increment', privateStateId: 'x' }), pr = await proof.proveTx(un.private.unprovenTx);
      o = { hex: Buffer.from(pr.serialize()).toString('hex'), ms: Date.now() - t };
    } else if (u.pathname === '/ids') { const tx: any = Transaction.deserialize('signature', 'proof', 'binding', Buffer.from(body, 'hex')); o = { ids: tx.identifiers().map(String), ttl: Math.min(...[...tx.intents.values()].map((i: any) => i.ttl.getTime())) }; }
    else if (u.pathname === '/seen') { const x = await gql('query ($i: HexEncoded!) { transactions(offset: { identifier: $i }) { block { height } ... on RegularTransaction { transactionResult { status } } } }', { i: p.get('id') }); o = (x.transactions ?? []).map((t: any) => `${t.block.height}:${t.transactionResult?.status}`); }
    else if (u.pathname === '/round') o = { round: await round(), block: (await gql('{ block { height timestamp } }')).block, address };
    else if (u.pathname === '/balance') { const s: any = await firstValueFrom(w.wallet.state()); o = { dust: String(s.dust.balance(new Date())), night: Object.values(s.unshielded.balances).map(String) }; }
    r.end(JSON.stringify(o ?? null));
  } catch (e: any) { log(q.url, String(e?.stack ?? e).slice(0, 600)); r.writeHead(500).end(JSON.stringify({ error: String(e?.message ?? e).slice(0, 400) })); }
}).listen(7799, '127.0.0.1', () => log('daemon on :7799'));
