// The start path on the devnet (Node: FileJournalStore, classic-level and memoryLocks in place of the browser's), as docs/START.md
// wires it: no onChange. startdev.ts <watch|now|wrong>; cwd = a device directory.
import path from 'node:path'; import fs from 'node:fs'; import WebSocket from 'ws'; import { Level } from 'level';
import { indexerPublicDataProvider } from '@midnightntwrk/midnight-js-indexer-public-data-provider';
import { httpClientProofProvider } from '@midnightntwrk/midnight-js-http-client-proof-provider';
import { NodeZkConfigProvider } from '@midnightntwrk/midnight-js-node-zk-config-provider';
import { createMidnightProviders } from '@midnightntwrk/midnight-js-utils';
import { LedgerTransaction } from '@midnightntwrk/midnight-js-types';
import { CompiledContract } from '@midnightntwrk/midnight-js-protocol/v9/compact-js';
import { ContractState } from '@midnightntwrk/midnight-js-protocol/v9/compact-runtime';
import * as T from './tally/managed/contract/index.js';
import { FileJournalStore, nodeLiveness } from '@proof-kit/call-guard';
import { memoryLocks } from '@proof-kit/call-guard/vault';
import { startCallGuard } from '@proof-kit/call-guard/start';
(globalThis as any).WebSocket ??= WebSocket;
const HERE = path.dirname(new URL(import.meta.url).pathname), ZK = path.join(HERE, 'tally/managed'), IDX = 'http://localhost:18088/api/v4/graphql', t0 = performance.now();
const log = (...a: unknown[]) => console.log(((performance.now() - t0) / 1000).toFixed(1).padStart(6) + 's', ...a);
const call = async (p: string, b?: unknown) => { const r = await fetch((process.env.WALLET_URL ?? 'http://127.0.0.1:7831') + p, { method: b ? 'POST' : 'GET', body: b ? JSON.stringify(b) : undefined }); const j: any = await r.json(); if (!r.ok) throw new Error('wallet: ' + j.error); return j; };
const k = await call('/keys'); let refuse = true; let sent = 0;
const wallet: any = { supportedEras: ['v9'], getCoinPublicKey: () => k.coin, getEncryptionPublicKey: () => k.enc,
  balanceTx: async (tx: any, ttl?: Date) => { const j = await call('/balance', { era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex'), ttl: ttl?.toISOString() }); return LedgerTransaction.fromBytes(j.era, 'Finalized', Buffer.from(j.hex, 'hex')); },
  // The popup is closed while the wallet is still relaying: the app hears Rejected at once, the bytes reach the node anyway.
  submitTx: async (tx: any) => { const b = { era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex') }; sent++;
    const go = call('/submit', b).then((r) => { log('WALLET forwarded, in a finalized block', r.txId.slice(0, 12)); return r.txId; });
    if (refuse) { refuse = false; go.catch((e) => log('WALLET (late) failed', e.message)); await new Promise((r) => setTimeout(r, 300)); log('WALLET answers Rejected, bytes on their way'); throw Object.assign(new Error('User rejected the transaction'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'user' }); }
    return go; } };
const witnesses = { bump: ({ privateState }: any) => [{ count: privateState.count + 1n }, privateState.count + 1n] as any };
const compiledContract: any = (CompiledContract.make('Tally', T.Contract as any) as any).pipe((CompiledContract as any).withWitnesses(witnesses), CompiledContract.withCompiledFileAssets(ZK));
const zk = new NodeZkConfigProvider(ZK); const pdp = indexerPublicDataProvider(IDX, 'ws://localhost:18088/api/v4/graphql/ws');
const providers: any = createMidnightProviders({ privateStateProvider: {} as any, publicDataProvider: pdp, zkConfigProvider: zk, proofProvider: httpClientProofProvider('http://localhost:6300', zk as any), walletProvider: wallet, midnightProvider: wallet, config: { networkId: 'undeployed', ttlSeconds: 600 } } as any);
const levels = new Map<string, any>();
const cg = await startCallGuard({ providers, name: 'r3a', indexerUri: IDX, lang: 'en' }, { journal: new FileJournalStore(path.join(process.cwd(), 'journal'), 'Device-Journal-Pass#2026!'), liveness: nodeLiveness(), locks: memoryLocks(), password: () => 'Device-Local-Pass#2026!',
  levelFactory: (name: string) => { let l = levels.get(name); if (!l) levels.set(name, l = new Level(path.join(process.cwd(), 'level-' + name))); return l; } });
log('started, recovered', cg.recovered.length);
const contractAddress = process.argv[2] === 'wrong' ? 'ab'.repeat(32) : fs.readFileSync(path.join(HERE, 'tally-addr.txt'), 'utf8').trim(); const spec = { contractAddress, privateStateId: 'tally', compiledContract };
const total = async () => Number((T as any).ledger((await pdp.queryContractState(contractAddress) as any).contractState.deserialize({ v9: ContractState }).data).total);
if (process.argv[2] === 'wrong') { for (const f of ['join', 'joinAsNew'] as const) { const j = await cg[f](spec, { count: 0n }); log(f, 'on an address nobody deployed at ->', j.ok ? 'OK?' : `${j.advice.code}: ${j.advice.text}`); } cg.stop(); process.exit(0); }
const before = await total(); const j = await cg.joinAsNew(spec, { count: 0n }); if (!j.ok) { log('join failed', j.advice.code, j.error); process.exit(1); } log('joined');
const press = async (n: number) => { const r = await j.contract.callTx.add(1n); log(`press ${n}:`, r.ok ? 'ok' : `${r.status} / ${r.advice.code} sendAgain=${r.sendAgain}`); return r; };
const one = await press(1);
if (process.argv[2] === 'watch') { for (;;) { const e = (await cg.guard.pending()).entries[0]; if (!e || e.landed) { log('the built-in watch settled it:', e ? `kept as a marker, landed ${e.landed}` : 'entry gone'); break; } await new Promise((r) => setTimeout(r, 200)); } }
const two = await press(2); await new Promise((r) => setTimeout(r, 25_000)); await cg.recover();
const device = Number((await cg.vault.forContract(contractAddress).get('tally') as any).count), chain = await total() - before;
console.log(`[start ${process.argv[2]}] chain +${chain} device +${device} | press 1: ${one.ok ? 'ok' : one.advice.code} | press 2: ${two.ok ? 'ok' : `${two.status}/${two.advice.code}`} | handed to the node: ${sent} | left ${(await cg.guard.pending()).entries.length}`);
cg.stop(); process.exit(0);
