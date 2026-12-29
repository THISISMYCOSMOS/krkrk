// A contract deployment cut off half way, with the plain official SDK on a real devnet: what is lost, and what
// findDeployedContract does afterwards. No call-guard code runs here (it is the reason for start/deploy.ts, INVARIANTS I60).
//
//   node test/devnet/deploy-cut.ts run [--rounds 3] [--log test/logs/deploy-cut-devnet.txt]
//   env: APP (the example counter's compiled dist, default /home/user/t3-work/apps/counter/dist), SEED_NO (funded genesis
//        seed 1-3, default 1), INDEXER (http://127.0.0.1:8088/api/v4/graphql), NODE_URL (http://127.0.0.1:9944), PROOF (http://127.0.0.1:6300)
//
// This process holds the wallet and reads the chain; the DApp is a process of its own with deployContract and the official
// Level store in a folder (classic-level in place of IndexedDB). A round: the DApp deploys; as soon as the wallet's submitTx
// has the bytes the DApp gets SIGKILL; the block comes; the DApp is opened again. The address is read off the transaction
// here, because the DApp itself never saw it. Before any of it one deployment that is not cut (control).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import WebSocket from 'ws';
import { onlyBalances } from '../../src/providers.ts';

(globalThis as any).WebSocket ??= WebSocket;
const E = process.env, APP = E.APP ?? '/home/user/t3-work/apps/counter/dist', ZK = path.join(APP, 'managed', 'counter'), PSID = 'counterPrivateState', COUNT = 41;
const INDEXER = E.INDEXER ?? 'http://127.0.0.1:8088/api/v4/graphql', INDEXER_WS = `${INDEXER.replace(/^http/, 'ws')}/ws`, NODE_URL = E.NODE_URL ?? 'http://127.0.0.1:9944', PROOF = E.PROOF ?? 'http://127.0.0.1:6300';
const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const t0 = performance.now(), out: string[] = [];
const log = (...a: unknown[]) => { const l = `${((performance.now() - t0) / 1000).toFixed(1).padStart(6)}s ${a.join(' ')}`; out.push(l); console.log(l); };

async function parts() {
  const [{ indexerPublicDataProvider }, { NodeZkConfigProvider }, { httpClientProofProvider }, { CompiledContract }, { ContractState }] = await Promise.all([import('@midnightntwrk/midnight-js-indexer-public-data-provider'), import('@midnightntwrk/midnight-js-node-zk-config-provider'),
    import('@midnightntwrk/midnight-js-http-client-proof-provider'), import('@midnightntwrk/midnight-js-protocol/v9/compact-js'), import('@midnightntwrk/midnight-js-protocol/v9/compact-runtime')]) as any[];
  const app: any = await import(pathToFileURL(path.join(APP, 'index.js')).href), zk = new NodeZkConfigProvider(ZK), pdp = indexerPublicDataProvider(INDEXER, INDEXER_WS);
  return { app, zk, pdp, proof: httpClientProofProvider(PROOF, zk), compiledContract: CompiledContract.make('counter', app.Counter.Contract).pipe(CompiledContract.withWitnesses(app.witnesses), CompiledContract.withCompiledFileAssets(ZK)),
    /** The keys that may maintain the contract, as the chain holds them. */
    committee: async (address: string): Promise<string[] | null> => { const r: any = await pdp.queryContractState(address); return r ? r.contractState.deserialize({ v9: ContractState }).maintenanceAuthority.committee.map((k: unknown) => JSON.stringify(k)) : null; } };
}

// ---------------------------------------------------------------- the DApp: node deploy-cut.ts dapp <folder> <wallet url> <step>...
async function dapp(dir: string, wallet: string, steps: string[]) {
  const [{ deployContract, findDeployedContract }, { levelPrivateStateProvider }, { LedgerTransaction }, { Level }, { signatureVerifyingKey }, P] = await Promise.all([import('@midnightntwrk/midnight-js-contracts'), import('@midnightntwrk/midnight-js-level-private-state-provider'), import('@midnightntwrk/midnight-js-types'), import('level' as string), import('@midnightntwrk/ledger-v9'), parts()]) as any[];
  const ask = async (p: string, b?: unknown) => { const r = await fetch(wallet + p, { method: 'POST', body: JSON.stringify(b ?? {}) }); const j: any = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
  const k = await ask('/keys'), hex = (tx: any) => ({ era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex') });
  const w = { supportedEras: ['v9'], getCoinPublicKey: () => k.coin, getEncryptionPublicKey: () => k.enc,
    balanceTx: onlyBalances(async (tx: any, ttl?: Date) => { const j = await ask('/balance', { ...hex(tx), ttl: ttl?.toISOString() }); return LedgerTransaction.fromBytes(j.era, 'Finalized', Buffer.from(j.hex, 'hex')); }),
    submitTx: async (tx: any) => (await ask('/submit', hex(tx))).txId };
  const levels = new Map<string, unknown>(); fs.mkdirSync(dir, { recursive: true });
  const store = levelPrivateStateProvider({ midnightDbName: 'dapp', accountId: k.coin, privateStoragePasswordProvider: () => 'Device-Store-Pass#2026!x', levelFactory: (n: string) => { let l = levels.get(n); if (!l) levels.set(n, l = new Level(path.join(dir, `level-${n}`))); return l as any; } } as any) as any;
  const providers = { privateStateProvider: store, zkConfigProvider: P.zk, publicDataProvider: P.pdp, proofProvider: P.proof, walletProvider: w, midnightProvider: w, config: { networkId: 'undeployed', ttlSeconds: 600 } };
  const say = (s: string, x: unknown) => console.log(`@ ${s} ${JSON.stringify(x)}`);
  /** Is the stored key one the contract's maintenance authority names? (the key itself is never printed) */
  const key = async (address: string) => { const s = await store.getSigningKey(address); return s === null || s === undefined ? 'none' : (await P.committee(address))?.includes(JSON.stringify(signatureVerifyingKey(s))) ? 'the contract\'s' : 'NOT the contract\'s'; };
  const held = async (address: string) => ({ key: await key(address), state: await store.forContract(address).get(PSID) });
  for (const s of steps) {
    const [what, address] = s.split('=');
    if (what === 'deploy') { const d = await deployContract(providers, { compiledContract: P.compiledContract, privateStateId: PSID, initialPrivateState: { privateCounter: COUNT } }); say('returned', d.deployTxData.public.contractAddress); }
    // every address the store knows anything of: what an app opened again could find by itself
    else if (what === 'look') { const e = await store.exportSigningKeys({ password: 'Look-Around-Pass#2026!' }).then(() => 'some', (x: any) => String(x?.name ?? x)); say('knows', { signingKeys: e, ...(await held(address)) }); }
    else if (what === 'find') { say('find', await findDeployedContract(providers, { compiledContract: P.compiledContract, contractAddress: address, privateStateId: PSID }).then(() => 'attached', (x: any) => `${x.name}`)); say('after-find', await held(address)); }
    else if (what === 'findnew') { say('find-with-state', await findDeployedContract(providers, { compiledContract: P.compiledContract, contractAddress: address, privateStateId: PSID, initialPrivateState: { privateCounter: 0 } }).then(() => 'attached, no error and no warning', (x: any) => `${x.name}`)); say('after-find-with-state', await held(address)); }
    else if (what === 'manage') { const c = await findDeployedContract(providers, { compiledContract: P.compiledContract, contractAddress: address, privateStateId: PSID }); say('manage', await Promise.race([c.contractMaintenanceTx.replaceAuthority((await store.getSigningKey(address))).then((r: any) => r.status, (x: any) => `${x.name}: ${String(x.message).replace(/\s+/g, ' ').slice(0, 160)}`), sleep(90_000).then(() => 'no answer in 90 s')])); }
  }
  process.exit(0);
}

// ---------------------------------------------------------------- the wallet, the chain and the rounds
async function run(rounds: number) {
  const gql = async (query: string): Promise<any> => ((await (await fetch(INDEXER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }), signal: AbortSignal.timeout(5000) })).json()) as any).data;
  try { await gql('{ block { height } }'); } catch { console.error(`no devnet: ${INDEXER} does not answer. This script starts none.`); process.exit(2); }
  const bestBlock = async () => parseInt(((await (await fetch(NODE_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'chain_getHeader', params: [] }) })).json()) as any).result.number, 16);
  const root = fs.mkdtempSync(path.join(tmpdir(), 'cg-deploy-cut-')), P = await parts();
  const [{ MidnightWalletProvider }, { LedgerTransaction }, { Transaction }, { default: pino }] = await Promise.all([import('@midnightntwrk/testkit-js'), import('@midnightntwrk/midnight-js-types'), import('@midnightntwrk/ledger-v9'), import('pino')]) as any[];
  const w: any = await MidnightWalletProvider.build(pino({ level: 'warn' }), { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: INDEXER, indexerWS: INDEXER_WS, node: NODE_URL, nodeWS: NODE_URL.replace(/^http/, 'ws'), proofServer: PROOF, faucet: undefined }, '0'.repeat(63) + (E.SEED_NO ?? '1'));
  log('wallet: starting and syncing, seed', E.SEED_NO ?? '1'); await w.start(true); log('wallet: ready');
  const hex = (x: any) => ({ era: x.era, hex: Buffer.from(x.serialize()).toString('hex') });
  /** What the wallet was handed last: the address of the contract it deploys, and the best block of the node just before. */
  let given: { address: string; id: string; best: number } | undefined, onGiven: (() => void) | undefined;
  const server = http.createServer(async (req, res) => {
    try {
      let b = ''; for await (const c of req) b += c; const j = JSON.parse(b || '{}'), tx = (kind: string) => LedgerTransaction.fromBytes(j.era, kind, Buffer.from(j.hex, 'hex'));
      let r: unknown;
      if (req.url === '/keys') r = { coin: String(w.getCoinPublicKey()), enc: String(w.getEncryptionPublicKey()) };
      else if (req.url === '/balance') r = hex(await w.balanceTx(tx('Unbound'), j.ttl ? new Date(j.ttl) : undefined));
      else {
        const f = tx('Finalized'), t = f.deserialize({ v9: Transaction });
        const deploy = [...t.intents.values()].flatMap((i: any) => i.actions).find((a: any) => a.initialState !== undefined && a.address !== undefined) as any;
        if (deploy) given = { address: String(deploy.address), id: String([...t.identifiers()][0]), best: await bestBlock() };
        const sent = w.submitTx(f); if (deploy) onGiven?.();
        r = { txId: await sent };
      }
      res.end(JSON.stringify(r));
    } catch (e) { res.statusCode = 500; res.end(JSON.stringify({ error: String(e).slice(0, 400) })); }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${(server.address() as any).port}`;
  const child = (dir: string, cut: boolean, ...steps: string[]) => new Promise<Record<string, any>>((done) => {
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), 'dapp', path.join(root, dir), url, ...steps], { stdio: ['ignore', 'pipe', 'pipe'], env: E }); let o = '', err = '';
    onGiven = cut ? () => p.kill('SIGKILL') : undefined;
    p.stdout.on('data', (d) => { o += d; }); p.stderr.on('data', (d) => { err += d; });
    p.on('close', (code, signal) => { const r: Record<string, any> = { exit: signal ?? code }; for (const l of o.split('\n')) { const m = /^@ (\S+) (.*)$/.exec(l); if (m) r[m[1]] = JSON.parse(m[2]); } if (code) r.error = err.trim().split('\n').slice(-3).join(' | ').slice(0, 400); done(r); });
  });
  /** The block the deployment landed in, and its status; null when it did not within 90 s. */
  const landed = async (g: NonNullable<typeof given>) => {
    for (let i = 0; i < 60; i++) {
      const t = (await gql(`{ transactions(offset: { identifier: "${g.id}" }) { block { height } ... on RegularTransaction { transactionResult { status } } } }`)).transactions?.[0];
      if (t) return { height: t.block.height as number, status: t.transactionResult.status as string }; await sleep(1500);
    }
    return null;
  };
  let bad = 0, same = 0;
  const check = (ok: boolean, what: string) => { if (!ok) bad++; log(`${ok ? 'PASS' : 'FAIL'} ${what}`); };
  try {
    const c = await child('control', false, 'deploy'), g0 = given!; await landed(g0);
    const c1 = await child('control', false, `look=${g0.address}`, `find=${g0.address}`);
    log(`control (not cut): returned ${c.returned === g0.address ? 'the address' : c.error}; ${JSON.stringify(c1)}`);
    check(c.returned === g0.address && c1.knows.key === "the contract's" && c1.knows.state?.privateCounter === COUNT, 'control: address returned, the contract\'s key and the first state are stored');
    for (let i = 1; i <= rounds; i++) {
      given = undefined; const dir = `cut-${i}`;
      const a = await child(dir, true, 'deploy'), g = given as unknown as NonNullable<typeof given>; if (!g) throw new Error(`round ${i}: nothing was handed to the wallet: ${JSON.stringify(a)}`);
      const at = await landed(g);
      log(`round ${i}: DApp ended by ${a.exit}, best block then ${g.best}; the deployment is ${at ? `on chain, block ${at.height}, ${at.status}` : 'NOT on chain'}: ${g.address}`);
      const contract = await P.committee(g.address);
      const b = await child(dir, false, `look=${g.address}`, `find=${g.address}`);
      log(`round ${i}: opened again: the store holds ${JSON.stringify(b.knows)}; findDeployedContract(address, privateStateId): ${b.find}; the store then ${JSON.stringify(b['after-find'])}`);
      const n = await child(dir, false, `findnew=${g.address}`, ...(i === 1 ? [`manage=${g.address}`] : []));
      log(`round ${i}: findDeployedContract with a new initialPrivateState: ${n['find-with-state']}; the store then ${JSON.stringify(n['after-find-with-state'])}${n.manage ? `; replaceAuthority with that key: ${n.manage}` : ''}${n.error ? ` ${n.error}` : ''}`);
      const ok = a.exit === 'SIGKILL' && a.returned === undefined && at !== null && at.height > g.best && contract !== null && b.knows.key === 'none' && b.knows.state === null;
      if (ok) same++;
      check(ok, `round ${i}: the contract landed after the DApp was gone; address never returned, key ${b.knows.key}, first state ${b.knows.state === null ? 'none' : 'stored'}`);
      check(n['after-find-with-state']?.key === "NOT the contract's", `round ${i}: findDeployedContract stored a key that is not the contract's, without an error`);
    }
  } finally { server.close(); fs.rmSync(root, { recursive: true, force: true }); }
  log(`a cut deployment with midnight-js 6.0.0 on a devnet: ${same}/${rounds} rounds: the contract is on chain, and its key, first state and address are not on the device; ${bad} check(s) failed`);
  const file = opt('--log'); if (file) fs.writeFileSync(file, `${out.join('\n')}\n`);
  process.exit(bad ? 1 : 0);
}

if (args[0] === 'dapp') await dapp(args[1], args[2], args.slice(3));
else if (args[0] === 'run') await run(Number(opt('--rounds') ?? 3));
else { console.error('usage: node test/devnet/deploy-cut.ts run [--rounds 3] [--log FILE]'); process.exit(2); }
