// NOT LACE. A connector-shaped test wallet for pretest.ts: the official testkit-js DAppConnectorWalletAdapter
// (midnight-js 6, implements DApp Connector API v4 ConnectedAPI) over the local devnet's funded wallet, exposed to the
// page over loopback HTTP. stub-connector.js (injected into the page) forwards window.midnight[<uuid>] calls here.
// Human approval is simulated on balanceUnsealedTransaction: POST /mode {balance:'approve'|'reject'|'hang', delayMs}.
//   docker compose -f test/devnet/devnet.yml -f test/devnet/devnet.override.yml up -d
//   node test/lace/stub/connector-daemon.ts          (port 7788; waits for the devnet wallet to sync)
import http from 'node:http';
import WebSocket from 'ws'; import pino from 'pino';
import { MidnightWalletProvider, DAppConnectorWalletAdapter } from '@midnightntwrk/testkit-js';
(globalThis as any).WebSocket ??= WebSocket;
const env = { walletNetworkId: 'undeployed', networkId: 'undeployed',
  indexer: 'http://localhost:8088/api/v4/graphql', indexerWS: 'ws://localhost:8088/api/v4/graphql/ws',
  node: 'http://localhost:9944', nodeWS: 'ws://localhost:9944', proofServer: 'http://localhost:6300', faucet: undefined };
const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);
const w: any = await MidnightWalletProvider.build(pino({ level: process.env.LOGLEVEL ?? 'warn' }), env as any, '0'.repeat(63) + '1');
await w.start(true);
const api = new DAppConnectorWalletAdapter(w, env as any);
log('synced');
let mode: { balance: 'approve' | 'reject' | 'hang'; delayMs: number } = { balance: 'approve', delayMs: 1500 };
let modeChanged: () => void = () => {};
const body = (req: http.IncomingMessage) => new Promise<any>((r) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => r(b ? JSON.parse(b) : {})); });
let queue = Promise.resolve(); // one wallet operation at a time (one seed, one DUST pool)
const serial = <T>(f: () => Promise<T>) => { const p = queue.then(f, f); queue = p.then(() => {}, () => {}); return p; };
const hex = (h: string) => Uint8Array.from(Buffer.from(h, 'hex'));
const ALLOWED = new Set(['getShieldedAddresses', 'getUnshieldedAddress', 'getDustAddress', 'getDustBalance', 'getShieldedBalances', 'getUnshieldedBalances', 'getConfiguration', 'getConnectionStatus', 'balanceUnsealedTransaction', 'submitTransaction']);
const rejected = () => ({ apiError: { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'User rejected the request (stub)' } });
http.createServer(async (req, res) => {
  res.setHeader('access-control-allow-origin', '*'); res.setHeader('access-control-allow-headers', '*');
  if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }
  const send = (code: number, o: unknown) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(o, (_k, v) => (typeof v === 'bigint' ? String(v) : v)));
  try {
    const j = await body(req);
    if (req.url === '/mode') { mode = { ...mode, ...j }; modeChanged(); log('mode', JSON.stringify(mode)); return send(200, mode); }
    if (req.url === '/prove') { // the wallet-side proving of getProvingProvider: key material comes with the request
      const kmp = { getZKIR: async () => hex(j.ir), getProverKey: async () => hex(j.pk), getVerifierKey: async () => hex(j.vk) };
      const pp: any = await api.getProvingProvider(kmp as any);
      const t = Date.now();
      const out = j.op === 'check' ? await pp.check(hex(j.preimage), j.keyLocation) : Buffer.from(await pp.prove(hex(j.preimage), j.keyLocation, j.binding === undefined ? undefined : BigInt(j.binding))).toString('hex');
      log(j.op, j.keyLocation.slice(0, 24), `${Date.now() - t} ms`);
      return send(200, { result: out });
    }
    if (req.url === '/rpc') {
      if (!ALLOWED.has(j.method)) return send(400, { error: 'method not in stub: ' + j.method });
      if (j.method === 'balanceUnsealedTransaction') {
        log('balance asked; mode', JSON.stringify(mode));
        if (mode.balance === 'hang') { await new Promise<void>((r) => { modeChanged = r; }); log('hang released (popup abandoned; nothing is returned)'); return send(200, rejected()); }
        await new Promise((r) => setTimeout(r, mode.delayMs));
        if (mode.balance === 'reject') { log('balance rejected (stub)'); return send(200, rejected()); }
      }
      const t = Date.now();
      const result = await serial(() => (api as any)[j.method](...(j.args ?? [])));
      if (j.method === 'balanceUnsealedTransaction' || j.method === 'submitTransaction') log(j.method, `${Date.now() - t} ms`);
      return send(200, { result });
    }
    res.writeHead(404).end();
  } catch (e) { log('ERR', req.url, String(e).slice(0, 300)); send(500, { error: String((e as any)?.message ?? e).slice(0, 500) }); }
}).listen(7788, '127.0.0.1', () => log('stub connector daemon on :7788'));
