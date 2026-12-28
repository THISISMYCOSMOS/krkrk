// contract.steps() and join(spec, { adopt }) on a real devnet (INVARIANTS I180-I182, I187-I189); results: test/logs/move-devnet.txt.
// The example counter: three increments as three equal steps, so the chain's own count shows a step that was made twice or not at all.
//
//   node test/devnet/move.ts run [--rounds 2] [--scenes steps,adopt] [--cuts 3:landed,...] [--log test/logs/move-devnet.txt]      env: as start-backup.ts
//
// This process holds the wallet and the chain's count; a page is a process with a folder of its own, killed with SIGKILL. Per round:
//   steps     nine cuts: before the wallet has the bytes of step 1, 2, 3; right after; when it is in a block and the page does not know.
//             Opened again, the same button is pressed until it says done                       -> the chain has 3 more, the device has 3
//   adopt     the app without call-guard (official Level store) deploys and calls once; the new version moves the data and the signing key
//             (cut: killed right after the old store was read, and opened again), calls once, and replaces the maintenance key with it
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import WebSocket from 'ws';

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
const die = () => { process.kill(process.pid, 'SIGKILL'); return new Promise<never>(() => {}); };

// ---------------------------------------------------------------- a page: node move.ts page <folder> <wallet url> <address> <what>...
async function page(dir: string, wallet: string, address: string, todo: string[]) {
  const [{ startCallGuard }, { FileJournalStore, nodeLiveness }, { memoryLocks }, { LedgerTransaction }, { Level }, { levelPrivateStateProvider }, P] = await Promise.all([import('../../start/index.ts'), import('../../src/index.ts'), import('../../vault/index.ts'), import('@midnightntwrk/midnight-js-types'), import('level' as string), import('@midnightntwrk/midnight-js-level-private-state-provider' as string), parts()]) as any[];
  const ask = async (p: string, b?: unknown) => { const r = await fetch(wallet + p, { method: 'POST', body: JSON.stringify(b ?? {}) }); const j: any = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
  const k = await ask('/keys'), say = (s: string, x: unknown) => console.log(`@ ${s} ${JSON.stringify(x)}`); let nth = 0, kill: { step: number; at: string } | undefined;
  const w = { supportedEras: ['v9'], getCoinPublicKey: () => k.coin, getEncryptionPublicKey: () => k.enc,
    balanceTx: async (tx: any, ttl?: Date) => { const j = await ask('/balance', { era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex'), ttl: ttl?.toISOString() }); return LedgerTransaction.fromBytes(j.era, 'Finalized', Buffer.from(j.hex, 'hex')); },
    submitTx: async (tx: any) => {
      const mine = ++nth === kill?.step ? kill.at : undefined; if (mine === 'before') return die();
      const had = mine ? await P.round(address) : 0, go = ask('/submit', { era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex') }); go.catch(() => {});
      if (mine === 'after') { await sleep(300); return die(); }
      if (mine === 'landed') { while (await P.round(address) === had) await sleep(50); return die(); }
      return (await go).txId;
    } };
  const base = { zkConfigProvider: P.zk, publicDataProvider: P.pdp, proofProvider: P.proof, walletProvider: w, midnightProvider: w, config: { networkId: 'undeployed', ttlSeconds: 600 } }, levels = new Map<string, unknown>(); fs.mkdirSync(dir, { recursive: true });
  const { setNetworkId } = await import('@midnightntwrk/midnight-js-network-id' as string).catch(() => ({})) as any; setNetworkId?.('undeployed');
  const old = () => levelPrivateStateProvider({ midnightDbName: path.join(dir, 'old'), privateStateStoreName: 'old-app', signingKeyStoreName: 'old-app-keys', accountId: k.coin, privateStoragePasswordProvider: () => 'Old-App-Store-Pass#2026!x' }) as any;
  if (todo[0] === 'old') { // the app before call-guard: midnight-js as its docs show it
    const { deployContract } = await import('@midnightntwrk/midnight-js-contracts') as any, s = old(), providers = { ...base, privateStateProvider: s };
    const d = await deployContract(providers, { compiledContract: P.compiledContract, privateStateId: PSID, initialPrivateState: { privateCounter: 0 } }), at = d.deployTxData.public.contractAddress;
    await d.callTx.increment(); say('deployed', at); say('key', JSON.stringify(await s.getSigningKey(at))); s.setContractAddress?.(at); say('value', (await (s.forContract?.(at) ?? s).get(PSID))?.privateCounter); process.exit(0);
  }
  const cg = await startCallGuard({ backup: 'remind', providers: base, name: 'move-dev', indexerUri: INDEXER, lang: 'en' },
    { journal: new FileJournalStore(path.join(dir, 'journal'), 'Device-Journal-Pass#2026!'), liveness: nodeLiveness(), locks: memoryLocks(), password: () => 'Device-Store-Pass#2026!x', levelFactory: (n: string) => { let l = levels.get(n); if (!l) levels.set(n, l = new Level(path.join(dir, `level-${n}`))); return l; } });
  const spec = { contractAddress: address, privateStateId: PSID, compiledContract: P.compiledContract }; let j: any; say('opened', cg.recovered.map((r: any) => r.steps ? `${r.advice.code} ${r.steps.done}/${r.steps.of}` : r.advice.code));
  for (const x of todo) {
    const [what, arg] = x.split('=');
    if (what === 'new') { j = await cg.joinAsNew(spec, { privateCounter: 0 }); say('new', j.ok || j.advice.code); }
    else if (what === 'join') { j = await cg.join(spec); say('join', j.ok || j.advice.code); }
    else if (what === 'adopt') { let asked = 0; j = await cg.join(spec, { adopt: async () => { asked++; const s = old(); s.setContractAddress?.(address); const r = { state: await (s.forContract?.(address) ?? s).get(PSID), signingKey: await s.getSigningKey(address), journal: null }; if (arg === 'cut') { say('cut', true); setTimeout(die, 40); } return r; } }); say('adopt', [j.ok || j.advice.code, asked]); }
    else if (what === 'steps') {
      if (arg) { const [step, at] = arg.split(':'); kill = { step: Number(step), at }; } const said: string[] = [];
      for (let i = 0; i < 60; i++) { const r = await j.contract.steps('three', { first: (c: any) => c.callTx.increment(), second: (c: any) => c.callTx.increment(), third: (c: any) => c.callTx.increment() }); said.push(r.ok ? 'done' : `${r.advice.code} at ${r.step}`); if (r.ok) break; await sleep(3000); }
      say('steps', said);
    }
    else if (what === 'call') { const r = await j.contract.callTx.increment(); say('call', r.ok || r.advice.code); }
    else if (what === 'key') say('key', JSON.stringify(await cg.vault.getSigningKey(address)));
    else if (what === 'replace') { const r = await cg.replaceAuthority(spec); say('replace', [r.ok, r.advice.code, String((r as any).error ?? '').slice(0, 200)]); }
    else if (what === 'value') say('value', (await cg.vault.forContract(address).get(PSID) as any)?.privateCounter ?? null);
  }
  cg.stop(); process.exit(0);
}

async function run(rounds: number, scenes: string[]) {
  const root = fs.mkdtempSync(path.join(tmpdir(), 'cg-move-devnet-')), P = await parts();
  const { MidnightWalletProvider } = await import('@midnightntwrk/testkit-js') as any, { LedgerTransaction } = await import('@midnightntwrk/midnight-js-types') as any, pino = (await import('pino')).default;
  const w: any = await MidnightWalletProvider.build(pino({ level: 'warn' }), { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: INDEXER, indexerWS: INDEXER_WS, node: NODE_URL, nodeWS: NODE_URL.replace(/^http/, 'ws'), proofServer: PROOF, faucet: undefined }, '0'.repeat(63) + (E.SEED_NO ?? '1'));
  await w.start(true); log('wallet: ready');
  const hex = (x: any) => ({ era: x.era, hex: Buffer.from(x.serialize()).toString('hex') });
  const server = http.createServer(async (req, res) => {
    try {
      let b = ''; for await (const c of req) b += c; const j = JSON.parse(b || '{}'), tx = (kind: string) => LedgerTransaction.fromBytes(j.era, kind, Buffer.from(j.hex, 'hex'));
      res.end(JSON.stringify(req.url === '/keys' ? { coin: String(w.getCoinPublicKey()), enc: String(w.getEncryptionPublicKey()) } : req.url === '/balance' ? hex(await w.balanceTx(tx('Unbound'), j.ttl ? new Date(j.ttl) : undefined)) : { txId: await w.submitTx(tx('Finalized')) }));
    } catch (e) { res.statusCode = 500; res.end(JSON.stringify({ error: String(e).slice(0, 400) })); }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${(server.address() as any).port}`; let bad = 0, n = 0;
  const dev = (dir: string, address: string, ...todo: string[]) => new Promise<Record<string, any>>((done) => {
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), 'page', path.join(root, dir), url, address, ...todo], { stdio: ['ignore', 'pipe', 'pipe'], env: E }); let o = '', err = '';
    p.stdout.on('data', (d) => { o += d; }); p.stderr.on('data', (d) => { err += d; });
    p.on('close', (code, signal) => { const r: Record<string, any> = { exit: signal ?? code }; for (const l of o.split('\n')) { const m = /^@ (\S+) (.*)$/.exec(l); if (m) r[m[1]] = JSON.parse(m[2]); } if (code) r.error = err.trim().split('\n').slice(-6).join(' | ').slice(0, 700); log(`  ${dir}: ${JSON.stringify({ ...r, ...(r.key ? { key: '(kept out of the log)' } : {}) })}`); done(r); });
  });
  const check = (ok: boolean, what: string) => { n++; if (!ok) bad++; log(`${ok ? 'PASS' : 'FAIL'} ${what}`); };
  try {
    const address = (await dev('deployer', '-', 'old')).deployed; if (!address) throw new Error('the counter was not deployed');
    for (let i = 1; i <= rounds; i++) {
      if (scenes.includes('steps')) for (const step of [1, 2, 3]) for (const at of ['before', 'after', 'landed']) {
        if (opt('--cuts') && !opt('--cuts')!.split(',').includes(`${step}:${at}`)) continue; let d = `steps${i}-${step}-${at}`, c0 = await P.round(address), a = await dev(d, address, 'new', `steps=${step}:${at}`);
        // the page can see the block before this script does, and is done before it is killed: that is no cut, so once more
        for (let t = 2; a.exit === 0 && t < 8; t++) { log(`  ${d}: done before it was killed, once more`); await sleep(8_000); d = `steps${i}-${step}-${at}-${t}`; c0 = await P.round(address); a = await dev(d, address, 'new', `steps=${step}:${at}`); }
         await sleep(at === 'after' ? 20_000 : 1_000);
        const b = await dev(d, address, 'join', 'steps', 'value'); await sleep(8_000); const more = await P.round(address) - c0;
        check(a.exit === 'SIGKILL' && b.steps?.at(-1) === 'done' && more === 3 && b.value === 3, `${d}: chain +${more}, device ${b.value}, opened with ${b.opened}, ${b.steps?.length} press(es)`);
      }
      if (scenes.includes('adopt')) for (const how of ['plain', 'cut']) {
        const d = `adopt${i}-${how}`, o = await dev(d, '-', 'old'); let cut: any; if (how === 'cut') cut = await dev(d, o.deployed, 'adopt=cut', 'value');
        const b = await dev(d, o.deployed, 'adopt', 'key', 'call', 'value', 'replace'), c = await dev(d, o.deployed, 'adopt', 'value');
        check((!cut || cut.exit === 'SIGKILL') && b.key === o.key && b.value === 2 && c.value === 2 && c.adopt?.[0] === true && /* (the old store is looked at again at every opening since I210: nothing of it is taken) */ b.replace?.[0] === true && await P.round(o.deployed) === 2, `${d}: same signing key ${b.key === o.key}, it replaced the maintenance key ${b.replace?.[0]}, device ${b.value}, chain ${await P.round(o.deployed)}, asked ${b.adopt?.[1]} then ${c.adopt?.[1]}`);
      }
    }
  } finally { server.close(); fs.rmSync(root, { recursive: true, force: true }); }
  log(`steps and adopt on a devnet: ${n} run(s), ${bad} failed`); const file = opt('--log'); if (file) fs.writeFileSync(file, `${out.join('\n')}\n`); process.exit(bad ? 1 : 0);
}

if (args[0] === 'page') await page(args[1], args[2], args[3], args.slice(4));
else if (args[0] === 'run') await run(Number(opt('--rounds') ?? 2), (opt('--scenes') ?? 'steps,adopt').split(','));
else { console.error('usage: node test/devnet/move.ts run [--rounds 2] [--scenes steps,adopt] [--log FILE]'); process.exit(2); }
