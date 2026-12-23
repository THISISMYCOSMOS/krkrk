// A long-lived wallet, like the Lace extension: it stays synced while the DApp process (private state + call-guard)
// is the thing that gets cut off. DApp processes reach it over loopback HTTP.  NET=preview node test/wallet-daemon.ts
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
import WebSocket from 'ws'; import pino from 'pino';
import { MidnightWalletProvider, syncWallet, waitForFunds } from '@midnightntwrk/testkit-js';
import { LedgerTransaction } from '@midnightntwrk/midnight-js-types';
import { firstValueFrom } from 'rxjs';
(globalThis as any).WebSocket ??= WebSocket;
const HERE = path.dirname(new URL(import.meta.url).pathname);
const env = { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: 'http://localhost:18088/api/v4/graphql', indexerWS: 'ws://localhost:18088/api/v4/graphql/ws',
  node: 'http://localhost:19944', nodeWS: 'ws://localhost:19944', proofServer: 'http://localhost:6300', faucet: undefined };
const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);
const seed = '0'.repeat(63) + (process.env.SEED ?? '1');
const w: any = await MidnightWalletProvider.build(pino({ level: process.env.LOGLEVEL ?? 'info' }), env as any, seed);
await w.start(false);
log('syncing'); await syncWallet(w.wallet, 2000, 3_600_000); log('synced');
await waitForFunds(w.wallet, env as any, false, w.unshieldedKeystore);
for (;;) { const s: any = await firstValueFrom(w.wallet.state()); const d = s.dust.balance(new Date()); log('dust', String(d)); if (d > 0n) break; await new Promise((r) => setTimeout(r, 20000)); }
const body = (req: http.IncomingMessage) => new Promise<any>((r) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => r(b ? JSON.parse(b) : {})); });
http.createServer(async (req, res) => {
  try {
    let out: unknown;
    if (req.url === '/keys') out = { coin: w.getCoinPublicKey(), enc: w.getEncryptionPublicKey() };
    else if (req.url === '/balance') { const j = await body(req); const tx = LedgerTransaction.fromBytes(j.era, 'Unbound', Buffer.from(j.hex, 'hex'));
      const f = await w.balanceTx(tx, j.ttl ? new Date(j.ttl) : undefined); out = { era: f.era, hex: Buffer.from(f.serialize()).toString('hex') }; }
    else if (req.url === '/submit') { const j = await body(req); const tx = LedgerTransaction.fromBytes(j.era, 'Finalized', Buffer.from(j.hex, 'hex'));
      out = { txId: await w.submitTx(tx) }; }
    else if (req.url === '/revert') { const j = await body(req); await w.wallet.revertTransaction(LedgerTransaction.fromBytes(j.era, 'Finalized', Buffer.from(j.hex, 'hex')).tx ?? LedgerTransaction.fromBytes(j.era, 'Finalized', Buffer.from(j.hex, 'hex'))); out = { ok: true }; }
    else if (req.url === '/state') { const s: any = await firstValueFrom(w.wallet.state()); out = { dust: String(s.dust.balance(new Date())), night: s.unshielded.balances }; }
    else { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(out, (_k, v) => typeof v === 'bigint' ? String(v) : v));
  } catch (e) { log('ERR', req.url, String(e).slice(0, 300)); res.writeHead(500).end(JSON.stringify({ error: String(e).slice(0, 500) })); }
}).listen(Number(process.env.PORT ?? 7777), '127.0.0.1', () => log('wallet daemon on :' + (process.env.PORT ?? 7777) + ''));
