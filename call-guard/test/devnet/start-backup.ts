// The start path's backup on a real devnet (INVARIANTS I51-I53); results: test/logs/start-backup-devnet.txt. What
// only a devnet can show: the real proof, wallet and indexer; a real contract signing key in the file; how long a transaction
// is under way when the file is made; and that a call carried in a file is found on the chain by another device.
//
//   node test/devnet/start-backup.ts run [--rounds 5] [--log test/logs/start-backup-devnet.txt]
//   env: APP (the example counter's compiled dist, default /home/user/t3-work/apps/counter/dist), SEED_NO (funded genesis
//        seed 1-3, default 1), INDEXER (http://127.0.0.1:8088/api/v4/graphql), NODE_URL (http://127.0.0.1:9944), PROOF (http://127.0.0.1:6300)
//
// This process holds the wallet and the chain's own count; every device is a process with a folder of its own (journal files
// and classic-level in place of IndexedDB, StartEnvironment). It uses docs/START.md's calls only. Scenes, per round:
//   plain     new device A: join as new, +1, backup, folder deleted; B: restore, +1            -> B's value = A's and B's calls
//   midcall   A: +1, then +1 and SIGKILL right after the wallet took the bytes and a backup was made; the block comes; B restores
//   before    the same, B restores at once, before the block
//   same      Q and R restore one file and both call; Q's file onto R. The counter's private state is a count, so both
//             devices hold the very same data                                                  -> backup-same
//   parted    the same, but the app wrote a value of its own on Q first (own=100)              -> backup-parted, R's data kept
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import WebSocket from 'ws';
import { onlyBalances } from '../../src/providers.ts';

(globalThis as any).WebSocket ??= WebSocket;
const E = process.env, APP = E.APP ?? '/home/user/t3-work/apps/counter/dist', ZK = path.join(APP, 'managed', 'counter'), PSID = 'counterPrivateState';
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
    round: async (address: string) => { const r: any = await pdp.queryContractState(address); return r ? Number(app.Counter.ledger(r.contractState.deserialize({ v9: ContractState }).data).round) : 0; } };
}

// ---------------------------------------------------------------- a device: node start-backup.ts device <folder> <wallet url> <address> <step>...
async function device(dir: string, wallet: string, address: string, steps: string[]) {
  const [{ startCallGuard }, { FileJournalStore, nodeLiveness }, { memoryLocks }, { LedgerTransaction }, { Level }, P] = await Promise.all([import('../../start/index.ts'), import('../../src/index.ts'), import('../../vault/index.ts'), import('@midnightntwrk/midnight-js-types'), import('level' as string), parts()]) as any[];
  const ask = async (p: string, b?: unknown) => { const r = await fetch(wallet + p, { method: 'POST', body: JSON.stringify(b ?? {}) }); const j: any = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
  const k = await ask('/keys'); let taken: (() => void) | undefined;
  const w = { supportedEras: ['v9'], getCoinPublicKey: () => k.coin, getEncryptionPublicKey: () => k.enc,
    balanceTx: onlyBalances(async (tx: any, ttl?: Date) => { const j = await ask('/balance', { era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex'), ttl: ttl?.toISOString() }); return LedgerTransaction.fromBytes(j.era, 'Finalized', Buffer.from(j.hex, 'hex')); }),
    submitTx: async (tx: any) => { const go = ask('/submit', { era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex') }); setTimeout(() => taken?.(), 300); return (await go).txId; } };
  const levels = new Map<string, unknown>(); fs.mkdirSync(dir, { recursive: true });
  const cg = await startCallGuard({ backup: 'remind', providers: { zkConfigProvider: P.zk, publicDataProvider: P.pdp, proofProvider: P.proof, walletProvider: w, midnightProvider: w, config: { networkId: 'undeployed', ttlSeconds: 600 } }, name: 'backup-dev', indexerUri: INDEXER, lang: 'en' },
    { journal: new FileJournalStore(path.join(dir, 'journal'), 'Device-Journal-Pass#2026!'), liveness: nodeLiveness(), locks: memoryLocks(), password: () => 'Device-Store-Pass#2026!x', levelFactory: (n: string) => { let l = levels.get(n); if (!l) levels.set(n, l = new Level(path.join(dir, `level-${n}`))); return l; } });
  const spec = { contractAddress: address, privateStateId: PSID, compiledContract: P.compiledContract }, say = (s: string, x: unknown) => console.log(`@ ${s} ${JSON.stringify(x)}`);
  let j: any;
  const backup = async (file: string) => { const b = await cg.makeBackup(); say('backup', [b.ok, b.advice.code]); if (b.ok) fs.writeFileSync(file, JSON.stringify({ file: await b.file.text(), code: b.code })); };
  for (const s of steps) {
    const [what, arg] = s.split('=');
    if (what === 'deploy') { const { deployContract } = await import('@midnightntwrk/midnight-js-contracts') as any; const d = await deployContract(cg.providers, { compiledContract: P.compiledContract, privateStateId: PSID, initialPrivateState: { privateCounter: 0 } }); say('deployed', d.deployTxData.public.contractAddress); }
    else if (what === 'new') { j = await cg.joinAsNew(spec, { privateCounter: 0 }); say('new', j.ok || j.advice.code); }
    else if (what === 'join') { j = await cg.join(spec); say('join', j.ok || j.advice.code); }
    else if (what === 'call') { const s0 = performance.now(), r = await j.contract.callTx.increment(); say('call', r.ok ? ['ok', Math.round(performance.now() - s0)] : [r.status, r.advice.code]); }
    else if (what === 'midcall') { const gone = new Promise<void>((r) => { taken = r; }); void j.contract.callTx.increment(); await gone; await backup(arg); process.kill(process.pid, 'SIGKILL'); }
    else if (what === 'own') { await cg.vault.forContract(address).set(PSID, { privateCounter: Number(arg) }); say('own', Number(arg)); }
    else if (what === 'backup') await backup(arg);
    else if (what === 'restore') { const { file, code } = JSON.parse(fs.readFileSync(arg, 'utf8')), r = await cg.restoreBackup(file, code); say('restore', [r.ok, r.advice.code, ...(r.report?.rows ?? []).map((x: any) => `${x.target?.signingKey ? 'key' : 'state'}:${x.verdict}${x.outcome ? `/${x.outcome}` : ''}`)]); }
    else if (what === 'settle') { for (let i = 0; i < 60 && (await cg.guard.pending()).entries.some((e: any) => !e.landed); i++) { await sleep(3000); await cg.recover(); } say('open', (await cg.guard.pending()).entries.filter((e: any) => !e.landed).length); }
    else if (what === 'value') say('value', (await cg.vault.forContract(address).get(PSID) as any)?.privateCounter ?? null);
  }
  cg.stop(); process.exit(0);
}

// ---------------------------------------------------------------- the wallet, the chain's count and the scenes
async function run(rounds: number) {
  try { await fetch(INDEXER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ block { height } }' }), signal: AbortSignal.timeout(5000) }); }
  catch { console.error(`no devnet: ${INDEXER} does not answer. This script starts none.`); process.exit(2); }
  const root = fs.mkdtempSync(path.join(tmpdir(), 'cg-backup-devnet-')), P = await parts();
  const { MidnightWalletProvider } = await import('@midnightntwrk/testkit-js') as any, { LedgerTransaction } = await import('@midnightntwrk/midnight-js-types') as any, pino = (await import('pino')).default;
  const w: any = await MidnightWalletProvider.build(pino({ level: 'warn' }), { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: INDEXER, indexerWS: INDEXER_WS, node: NODE_URL, nodeWS: NODE_URL.replace(/^http/, 'ws'), proofServer: PROOF, faucet: undefined }, '0'.repeat(63) + (E.SEED_NO ?? '1'));
  log('wallet: starting and syncing'); await w.start(true); log('wallet: ready');
  const hex = (x: any) => ({ era: x.era, hex: Buffer.from(x.serialize()).toString('hex') });
  const server = http.createServer(async (req, res) => {
    try {
      let b = ''; for await (const c of req) b += c; const j = JSON.parse(b || '{}'), tx = (kind: string) => LedgerTransaction.fromBytes(j.era, kind, Buffer.from(j.hex, 'hex'));
      const r = req.url === '/keys' ? { coin: String(w.getCoinPublicKey()), enc: String(w.getEncryptionPublicKey()) } : req.url === '/balance' ? hex(await w.balanceTx(tx('Unbound'), j.ttl ? new Date(j.ttl) : undefined)) : { txId: await w.submitTx(tx('Finalized')) };
      res.end(JSON.stringify(r));
    } catch (e) { res.statusCode = 500; res.end(JSON.stringify({ error: String(e).slice(0, 400) })); }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${(server.address() as any).port}`;
  let address = '-', bad = 0;
  const dev = (dir: string, ...steps: string[]) => new Promise<Record<string, any>>((done) => {
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), 'device', path.join(root, dir), url, address, ...steps], { stdio: ['ignore', 'pipe', 'pipe'], env: E }); let o = '', err = '';
    p.stdout.on('data', (d) => { o += d; }); p.stderr.on('data', (d) => { err += d; });
    p.on('close', (code, signal) => { const r: Record<string, any> = { exit: signal ?? code }; for (const l of o.split('\n')) { const m = /^@ (\S+) (.*)$/.exec(l); if (m) r[m[1]] = JSON.parse(m[2]); } if (code) r.error = err.trim().split('\n').slice(-3).join(' | ').slice(0, 400); log(`  ${dir}: ${JSON.stringify(r)}`); done(r); });
  });
  const check = (ok: boolean, what: string) => { if (!ok) bad++; log(`${ok ? 'PASS' : 'FAIL'} ${what}`); };
  try {
    address = (await dev('deployer', 'deploy')).deployed; if (!address) throw new Error('the counter was not deployed'); log('deployed', address);
    for (let i = 1; i <= rounds; i++) {
      const f = (n: string) => path.join(root, `${n}-${i}.json`), gone = (d: string) => fs.rmSync(path.join(root, d), { recursive: true, force: true });
      let c0 = await P.round(address);
      await dev(`pA${i}`, 'new', 'call', `backup=${f('plain')}`); gone(`pA${i}`);
      let b = await dev(`pB${i}`, 'join', `restore=${f('plain')}`, 'join', 'call', 'value'); check(b.restore?.[1] === 'restored' && b.value === await P.round(address) - c0, `plain ${i}: device ${b.value}, chain +${await P.round(address) - c0}, ${b.restore?.slice(2)}`);
      for (const when of ['midcall', 'before'] as const) {
        c0 = await P.round(address); const a = await dev(`${when}A${i}`, 'new', 'call', `midcall=${f(when)}`); gone(`${when}A${i}`);
        if (when === 'midcall') await sleep(30_000);
        b = await dev(`${when}B${i}`, `restore=${f(when)}`, 'settle', 'join', 'value'); await sleep(15_000); const d = await P.round(address) - c0;
        check(a.exit === 'SIGKILL' && b.restore?.[0] === true && b.open === 0 && b.value === d && d >= 1, `${when} ${i}: device ${b.value}, chain +${d}, ${b.restore?.slice(2)}`);
      }
      for (const kind of ['same', 'parted'] as const) {
        const one = await dev(`${kind}Q${i}`, `restore=${f('plain')}`, 'join', ...(kind === 'parted' ? ['own=100'] : []), 'call', `backup=${f(kind)}`, 'value');
        const two = await dev(`${kind}R${i}`, `restore=${f('plain')}`, 'join', 'call', `restore=${f(kind)}`, 'value');
        check(two.restore?.[1] === `backup-${kind}` && one.value === (kind === 'parted' ? 101 : 2) && two.value === 2, `${kind} ${i}: ${two.restore}, Q has ${one.value}, R keeps ${two.value}`);
      }
    }
  } finally { server.close(); fs.rmSync(root, { recursive: true, force: true }); }
  log(`start backup on a devnet: ${rounds} round(s) of 5 scenes, ${bad} failed`);
  const file = opt('--log'); if (file) fs.writeFileSync(file, `${out.join('\n')}\n`);
  process.exit(bad ? 1 : 0);
}

if (args[0] === 'device') await device(args[1], args[2], args[3], args.slice(4));
else if (args[0] === 'run') await run(Number(opt('--rounds') ?? 5));
else { console.error('usage: node test/devnet/start-backup.ts run [--rounds 5] [--log FILE]'); process.exit(2); }
