// Adversarial devnet driver; only the installed tarball's public API. cwd = a device directory.
//   deploy | call <n> | reconcile | doctor | state | discard <keyIdx>
// WMODE: ''|refuse|send-reject|send-reject-bare|send-perm|send-1010|send-disc|hold  (what the wallet's submitTx does)
import path from 'node:path'; import fs from 'node:fs'; import WebSocket from 'ws';
import { createMidnightProviders } from '@midnightntwrk/midnight-js-utils';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { indexerPublicDataProvider } from '@midnightntwrk/midnight-js-indexer-public-data-provider';
import { httpClientProofProvider } from '@midnightntwrk/midnight-js-http-client-proof-provider';
import { NodeZkConfigProvider } from '@midnightntwrk/midnight-js-node-zk-config-provider';
import { deployContract } from '@midnightntwrk/midnight-js-contracts';
import { LedgerTransaction } from '@midnightntwrk/midnight-js-types';
import { CompiledContract } from '@midnightntwrk/midnight-js-protocol/v9/compact-js';
import { ContractState } from '@midnightntwrk/midnight-js-protocol/v9/compact-runtime';
import * as T from './tally/managed/contract/index.js';
import { createCallGuard, FileJournalStore, wasNotSent } from '@proof-kit/call-guard';
(globalThis as any).WebSocket ??= WebSocket;
const HERE = path.dirname(new URL(import.meta.url).pathname), ZK = path.join(HERE, 'tally/managed'), ADDR = process.env.ADDR_FILE ?? path.join(HERE, 'tally-addr.txt'), PSID = 'tally';
const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);
const MODE = process.env.WMODE ?? '', IDX = process.env.IDX ?? 'http://localhost:8088/api/v4/graphql';
const witnesses = { bump: ({ privateState }: any) => [{ count: privateState.count + 1n }, privateState.count + 1n] as any };
const compiled: any = (CompiledContract.make('Tally', T.Contract as any) as any).pipe((CompiledContract as any).withWitnesses(witnesses), CompiledContract.withCompiledFileAssets(ZK));
const W = process.env.WALLET_URL ?? 'http://127.0.0.1:7821';
const call = async (p: string, b?: unknown) => { const r = await fetch(W + p, { method: b ? 'POST' : 'GET', body: b ? JSON.stringify(b) : undefined }); const j: any = await r.json(); if (!r.ok) throw new Error('wallet: ' + j.error); return j; };
const api = (code: string, reason: string, typed = true) => Object.assign(new Error(reason), typed ? { type: 'DAppConnectorAPIError' } : {}, { code, reason });
const k = await call('/keys');
const wallet: any = { supportedEras: ['v9'], getCoinPublicKey: () => k.coin, getEncryptionPublicKey: () => k.enc,
  balanceTx: async (tx: any, ttl?: Date) => { const j = await call('/balance', { era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex'), ttl: ttl?.toISOString() }); return LedgerTransaction.fromBytes(j.era, 'Finalized', Buffer.from(j.hex, 'hex')); },
  submitTx: async (tx: any) => {
    if (MODE === 'measure') { const ids = [fs.readFileSync('txs.txt','utf8').trim().split('\n').pop()!]; const t = Date.now(); const sub = call('/submit', { era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex') }); let back = 0; void sub.then(() => { back = Date.now() - t; }, (e) => log('ERR submit', e.message));
      for (;;) { const r: any = await (await fetch(IDX, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ head: block { height timestamp } t: transactions(offset: { identifier: "' + ids[0] + '" }) { block { height timestamp } } }' }) })).json();
        const b = r.data?.t?.[0]?.block; if (b) { log('SEEN', JSON.stringify({ seenMs: Date.now() - t, blockTsMinusSubmitMs: Number(b.timestamp) - t, block: b.height, facadeBackMs: back })); break; } if (Date.now() - t > 120000) { log('NOT SEEN', JSON.stringify(r).slice(0, 300)); break; } await new Promise((x) => setTimeout(x, 200)); }
      return (await sub).txId; }
    log('WALLET submit mode=' + (MODE || 'normal'));
    fs.writeFileSync('last.hex', Buffer.from(tx.serialize()).toString('hex'));
    if (MODE === 'cut-before') { log('CUT before any byte left'); process.kill(process.pid, 'SIGKILL'); await new Promise(() => {}); }
    if (MODE === 'cut-raw' || MODE === 'raw') { const r: any = await (await import('./raw.mjs')).rawSubmit(Buffer.from(tx.serialize()).toString('hex')); log('NODE raw answer', JSON.stringify(r)); if (MODE === 'cut-raw') { process.kill(process.pid, 'SIGKILL'); await new Promise(() => {}); } if (r.err) throw new Error(r.err); return fs.readFileSync('txs.txt','utf8').trim().split('\n').at(-1); }
    if (MODE === 'raw-twice') { const { rawSubmit } = await import('./raw.mjs'); const hex = Buffer.from(tx.serialize()).toString('hex'); log('NODE 1st answer', JSON.stringify(await rawSubmit(hex))); await new Promise((r) => setTimeout(r, Number(process.env.GAP ?? 12000))); const r: any = await rawSubmit(hex); log('NODE 2nd answer', JSON.stringify(r)); if (r.err) throw new Error(r.err); return fs.readFileSync('txs.txt','utf8').trim().split('\n').at(-1); }
    if (MODE === 'refuse') throw api('Rejected', 'User rejected the transaction');
    if (MODE === 'race') { void call('/submit', { era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex') }).then((r) => log('WALLET (late) forwarded, id', r.txId), (e) => log('WALLET (late) error', e.message)); await new Promise((r) => setTimeout(r, 300)); throw api('Rejected', 'User rejected the transaction'); }
    if (MODE === 'hold') return new Promise(() => {});
    const id = (await call('/submit', { era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex') })).txId; log('WALLET forwarded, id', id);
    if (MODE === 'twice') { log('WALLET sends the same bytes again'); await call('/submit', { era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex') }); }
    if (MODE === 'send-reject') throw api('Rejected', 'User rejected the transaction');
    if (MODE === 'send-reject-bare') throw api('Rejected', 'rejected', false);
    if (MODE === 'send-perm') throw api('PermissionRejected', 'permission lost');
    if (MODE === 'send-1010') throw new Error('1010: Invalid Transaction: Custom error: 196');
    if (MODE === 'send-disc') throw api('Disconnected', 'connection lost');
    return id; } };
const zk = new NodeZkConfigProvider(ZK), hp: any = httpClientProofProvider('http://localhost:6300', zk as any);
const providers: any = createMidnightProviders({
  privateStateProvider: levelPrivateStateProvider({ privateStateStoreName: 'ps', signingKeyStoreName: 'ps-signing-keys', privateStoragePasswordProvider: () => 'Device-Local-Pass#2026!', accountId: k.coin } as any),
  publicDataProvider: indexerPublicDataProvider(IDX, 'ws://localhost:8088/api/v4/graphql/ws'), zkConfigProvider: zk,
  proofProvider: { ...hp, proveTx: async (...a: any[]) => { log('PROVE start'); const r = await hp.proveTx(...a); log('PROVE done'); return r; } },
  walletProvider: wallet, midnightProvider: wallet, config: { networkId: 'undeployed', ttlSeconds: Number(process.env.TTL ?? 600) } } as any);
const guard = createCallGuard(providers, { fastDrop: process.env.FASTDROP === '1', waitMs: process.env.WAITMS ? Number(process.env.WAITMS) : undefined, indexerUri: IDX, journal: new FileJournalStore(path.join(process.cwd(), 'journal'), 'Device-Journal-Pass#2026!'),
  onEvent: (e: any) => { if (cmd === 'loop') return; if (e.kind === 'beforeSubmit') fs.appendFileSync('txs.txt', e.entry.txIds[0] + '\n'); log('EV', e.kind, 'phase=' + e.entry?.phase, 'tx=' + e.entry?.txIds?.[0], 'origin=' + e.entry?.origin?.slice(0, 12), e.outcome ?? '', e.detail ?? '', e.journal ?? ''); } } as any);
const addr = () => fs.readFileSync(ADDR, 'utf8').trim();
const show = (r: any) => JSON.stringify({ outcome: r.outcome, detail: r.detail, reason: r.reason, journal: r.journal, retryAfterMs: r.retryAfterMs, settlesAfter: r.settlesAfter, chainTime: r.chainTime, ms: Math.round(r.ms), id: r.entry?.id?.slice(0, 8) });
const [cmd, arg] = process.argv.slice(2); const t0 = performance.now(); log('START', cmd, arg ?? '', 'pid', process.pid);
try {
  if (cmd === 'deploy') { const d: any = await deployContract(providers, { compiledContract: compiled, privateStateId: PSID, initialPrivateState: { count: 0n } } as any); fs.writeFileSync(ADDR, d.deployTxData.public.contractAddress); log('deployed', addr()); }
  else if (cmd === 'join') { await providers.privateStateProvider.forContract(addr()).set(PSID, { count: 0n }); log('joined'); }
  else if (cmd === 'call') { const r: any = await guard.callTx({ compiledContract: compiled, contractAddress: addr(), circuitId: 'add', privateStateId: PSID, args: [BigInt(arg ?? 1)] }); log('CALL OK', r.status, 'block', r.blockHeight, r.txId); }
  else if (cmd === 'measure') { for (let i = 0; i < Number(arg); i++) { const r: any = await guard.callTx({ compiledContract: compiled, contractAddress: addr(), circuitId: 'add', privateStateId: PSID, args: [1n] }); log('OK', r.blockHeight); await new Promise((x) => setTimeout(x, 1000 + Math.random() * 6000)); } }
  else if (cmd === 'reconcile') { const rs = await guard.reconcile(); log('RECONCILE', rs.length); for (const r of rs) log('  ', show(r)); }
  else if (cmd === 'loop') { let last = '', n = 0; const end = Date.now() + Number(arg) * 1000; while (Date.now() < end) { const rs = await guard.reconcile(); n++; const now = rs.map((r: any) => r.outcome + '|' + r.journal + '|' + String(r.detail).replace(/[0-9]{4}-[0-9T:.-]+Z/g, 'T').slice(0, 170)).join() || 'EMPTY';
      if (now !== last) { log('CHANGE #' + n, rs.map(show).join(' ') || 'EMPTY'); last = now; if (/no block 1/.test(now)) { const e: any = (await guard.pending()).entries[0]; log('discard({id}) now ->', await guard.discard(e.key, { id: e.id }).then(() => 'REMOVED', (x: any) => 'refused: ' + x.message)); log('new callTx now ->', await guard.callTx({ compiledContract: compiled, contractAddress: addr(), circuitId: 'add', privateStateId: PSID, args: [1n] }).then(() => 'SENT', (x: any) => x.constructor.name + ' ' + x.message.slice(0, 260))); } }
      await new Promise((r) => setTimeout(r, 300)); } log('loops', n, 'entries left', (await guard.pending()).entries.length); }
  else if (cmd === 'discard') { const p: any = await guard.pending(); const e = p.entries[0]; log('DISCARD', JSON.stringify(await guard.discard(e.key, { id: e.id }))); }
  else if (cmd === 'doctor') { const p: any = await guard.pending(); log('PENDING', p.entries.length); for (const e of p.entries) log('  ', e.id.slice(0, 8), e.phase, e.txIds?.[0], e.ttl, 'origin=' + e.origin); }
  else if (cmd === 'state') { const l: any = (T as any).ledger((await providers.publicDataProvider.queryContractState(addr())).contractState.deserialize({ v9: ContractState }).data); const p = await providers.privateStateProvider.forContract(addr()).get(PSID); log(`STATE chain total=${l.total} calls=${l.calls} | device count=${p?.count}`); }
} catch (e: any) { log('ERR', e?.constructor?.name, String(e?.message ?? e).slice(0, 400), 'wasNotSent=' + wasNotSent(e), 'outcome=' + e?.outcome, 'journal=' + e?.journal, 'cause=' + (e?.cause?.code ?? e?.cause?.message ?? '-'), e?.settled ? 'settled=' + show(e.settled) : ''); }
log('END', ((performance.now() - t0) / 1000).toFixed(2) + 's'); process.exit(0);
