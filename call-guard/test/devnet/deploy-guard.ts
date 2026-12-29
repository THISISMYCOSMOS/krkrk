// deploy() of the start path on a real devnet (INVARIANTS I60-I65), killed at the moments test/devnet/deploy-cut.ts shows the plain
// SDK to lose everything at; results: test/logs/deploy-guard-devnet.txt.
//
//   node test/devnet/deploy-guard.ts run [--rounds 5] [--only gone,stored] [--log test/logs/deploy-guard-devnet.txt]
//   env: as test/devnet/deploy-cut.ts (APP, SEED_NO, INDEXER, NODE_URL, PROOF); PLAIN=<folder of test/devnet/board.compact, compiled>:
//        the same with a contract without private state (kind instead of privateStateId)
//
// This process holds the wallet and counts the contracts on chain; the DApp is a process of its own with startCallGuard and its
// storage in a folder (journal files and classic-level in place of IndexedDB, StartEnvironment). SIGKILL
//   proving    while the transaction is being proved: nothing was sent            -> "not deployed", nothing left
//   balancing  the wallet was asked for the fee, its answer is never heard      -> the same (at most 3 rounds, last of all: the
//              wallet keeps a dust coin booked for each such answer, and with five booked it had none left)
//   written    the journal has it, the wallet has not been given it               -> sent at the next start, deployed
//   given      the wallet's submitTx has the bytes, no block yet (deploy-cut's)   -> deployed
//   stored     seen in a block, the first state is stored, the signing key not    -> deployed
// Then the page is opened again; what it says, holds and can do is compared with the chain: its key is one the contract's
// maintenance authority names, deploy() pressed again without having heard makes no second contract, join() and a call work, and
// (first round of each) the key changes the maintenance authority. And once each: a backup made while the bytes are on
// their way, the folder deleted, restored on another device; a wallet that refuses; a deployment that is never sent (TTL).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import WebSocket from 'ws';
import { onlyBalances } from '../../src/providers.ts';

(globalThis as any).WebSocket ??= WebSocket;
const E = process.env, APP = E.APP ?? '/home/user/t3-work/apps/counter/dist', PLAIN = E.PLAIN, ZK = PLAIN ?? path.join(APP, 'managed', 'counter'), PSID = 'counterPrivateState', COUNT = PLAIN ? null : 41, STATES = PLAIN ? 0 : 1, ID = PLAIN ? {} : { privateStateId: PSID };
const INDEXER = E.INDEXER ?? 'http://127.0.0.1:8088/api/v4/graphql', INDEXER_WS = `${INDEXER.replace(/^http/, 'ws')}/ws`, NODE_URL = E.NODE_URL ?? 'http://127.0.0.1:9944', PROOF = E.PROOF ?? 'http://127.0.0.1:6300';
const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const t0 = performance.now(), out: string[] = [];
const log = (...a: unknown[]) => { const l = `${((performance.now() - t0) / 1000).toFixed(1).padStart(6)}s ${a.join(' ')}`; out.push(l); console.log(l); };

async function parts() {
  const [{ indexerPublicDataProvider }, { NodeZkConfigProvider }, { httpClientProofProvider }, { CompiledContract }, { ContractState }] = await Promise.all([import('@midnightntwrk/midnight-js-indexer-public-data-provider'), import('@midnightntwrk/midnight-js-node-zk-config-provider'),
    import('@midnightntwrk/midnight-js-http-client-proof-provider'), import('@midnightntwrk/midnight-js-protocol/v9/compact-js'), import('@midnightntwrk/midnight-js-protocol/v9/compact-runtime')]) as any[];
  const app: any = await import(pathToFileURL(PLAIN ? path.join(PLAIN, 'contract', 'index.js') : path.join(APP, 'index.js')).href), zk = new NodeZkConfigProvider(ZK), pdp = indexerPublicDataProvider(INDEXER, INDEXER_WS);
  return { app, zk, pdp, proof: httpClientProofProvider(PROOF, zk), compiledContract: PLAIN ? CompiledContract.make('board', app.Contract).pipe(CompiledContract.withVacantWitnesses, CompiledContract.withCompiledFileAssets(ZK)) : CompiledContract.make('counter', app.Counter.Contract).pipe(CompiledContract.withWitnesses(app.witnesses), CompiledContract.withCompiledFileAssets(ZK)),
    committee: async (address: string): Promise<string[] | null> => { const r: any = await pdp.queryContractState(address); return r ? r.contractState.deserialize({ v9: ContractState }).maintenanceAuthority.committee.map((k: unknown) => JSON.stringify(k)) : null; } };
}

// ---------------------------------------------------------------- the DApp: node deploy-guard.ts dapp <folder> <wallet url> <step>...     DIE: where it kills itself
async function dapp(dir: string, wallet: string, steps: string[]) {
  const [{ startCallGuard }, { FileJournalStore, nodeLiveness }, { memoryLocks }, { LedgerTransaction }, { Level }, { signatureVerifyingKey }, P] = await Promise.all([import('../../start/index.ts'), import('../../src/index.ts'), import('../../vault/index.ts'), import('@midnightntwrk/midnight-js-types'), import('level' as string), import('@midnightntwrk/ledger-v9'), parts()]) as any[];
  const ask = async (p: string, b?: unknown) => { const r = await fetch(wallet + p, { method: 'POST', body: JSON.stringify(b ?? {}) }); const j: any = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
  const die = (at: string) => { if (E.DIE === at) process.kill(process.pid, 'SIGKILL'); };
  const k = await ask('/keys'), hex = (tx: any) => ({ era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex') }); let refuse = !!E.REFUSE, given: (() => void) | undefined;
  const w = { supportedEras: ['v9'], getCoinPublicKey: () => k.coin, getEncryptionPublicKey: () => k.enc,
    balanceTx: onlyBalances(async (tx: any, ttl?: Date) => { if (E.DIE === 'balancing') setTimeout(() => die('balancing'), 50); const j = await ask('/balance', { ...hex(tx), ttl: ttl?.toISOString() }); return LedgerTransaction.fromBytes(j.era, 'Finalized', Buffer.from(j.hex, 'hex')); }),
    submitTx: async (tx: any) => { die('written'); if (refuse) throw Object.assign(new Error('user rejected the transaction'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'user' }); const go = ask('/submit', hex(tx)); setTimeout(() => given?.(), 200); return (await go).txId; } };
  const proof = E.DIE === 'proving' ? { ...P.proof, proveTx: async (...a: any[]) => { void P.proof.proveTx(...a).catch(() => {}); await sleep(5); die('proving'); } } : P.proof;
  const levels = new Map<string, unknown>(); fs.mkdirSync(dir, { recursive: true });
  const row = (r: any) => [r.outcome, r.advice.code, r.sendAgain, r.deployment?.contractAddress ?? null];
  /** What onChange told a person (the watch can be the one that sees the end). */
  const told: any[] = [];
  const cg = await startCallGuard({ backup: 'remind', onChange: (rs: any[]) => { for (const r of rs) if (r.advice.kind === 'show') told.push(row(r)); }, providers: { zkConfigProvider: P.zk, publicDataProvider: P.pdp, proofProvider: proof, walletProvider: w, midnightProvider: w, config: { networkId: 'undeployed', ttlSeconds: Number(E.TTL ?? 600) } }, name: 'deploy-dev', indexerUri: INDEXER, lang: 'en' },
    { journal: new FileJournalStore(path.join(dir, 'journal'), 'Device-Journal-Pass#2026!'), deployJournal: new FileJournalStore(path.join(dir, 'deploys'), 'Device-Journal-Pass#2026!'), liveness: nodeLiveness(), locks: memoryLocks(), password: () => 'Device-Store-Pass#2026!x', levelFactory: (n: string) => { let l = levels.get(n); if (!l) levels.set(n, l = new Level(path.join(dir, `level-${n}`))); return l; } });
  if (E.DIE === 'stored') (cg.vault as any).importSigningKeyRecord = async () => { die('stored'); };
  const say = (s: string, x: unknown) => console.log(`@ ${s} ${JSON.stringify(x)}`), spec = { compiledContract: P.compiledContract, ...(PLAIN ? { kind: 'board' } : { ...ID, initialPrivateState: { privateCounter: COUNT } }) };
  /** Is the stored key one the contract's maintenance authority names? (the key itself is never printed) */
  const keyOf = async (address: string) => { const s = await cg.vault.getSigningKey(address); return s === null || s === undefined ? 'none' : (await P.committee(address))?.includes(JSON.stringify(signatureVerifyingKey(s))) ? 'the contract\'s' : 'NOT the contract\'s'; };
  const open = async () => (await cg.deployGuard?.pending())?.entries.filter((e: any) => !e.landed).length ?? 0;
  say('recovered', cg.recovered.map(row));
  for (const s of steps) {
    const [what, arg] = s.split('=');
    if (what === 'deploy' || what === 'again') { if (what === 'again') refuse = false; const r = await cg.deploy(spec); say(what, r.ok ? ['ok', r.contractAddress] : [r.status, r.advice.code, r.contractAddress ?? null, String((r.error as any)?.message ?? '').slice(0, 160)]); }
    // looks until nothing is under way any more (60 s apart at most the watch would; here every 3 s)
    else if (what === 'settle') { let last: unknown[] = []; for (let i = 0; i < Number(arg ?? 40); i++) { const l = await cg.recover(); if (l.length) last = l.map(row); if (!await open()) break; await sleep(3000); } await sleep(50); say('settled', [...told, ...last]); say('open', await open()); }
    else if (what === 'held') say('held', { ...(arg ? { key: await keyOf(arg), state: (await cg.vault.forContract(arg).get(PSID) as any)?.privateCounter ?? null } : {}), keys: (await cg.vault.listSigningKeys()).length, states: (await cg.vault.list()).entries.length });
    else if (what === 'use') { const j = await cg.join({ contractAddress: arg, ...ID, compiledContract: P.compiledContract }); if (!j.ok) say('use', j.advice.code); else { const r = await (PLAIN ? j.contract.callTx.post(7n) : j.contract.callTx.increment()); say('use', [r.ok || (r as any).advice.code, (await cg.vault.forContract(arg).get(PSID) as any)?.privateCounter]); } }
    else if (what === 'manage') { const j = await cg.join({ contractAddress: arg, ...ID, compiledContract: P.compiledContract }); say('manage', await Promise.race([(j as any).contract.deployed.contractMaintenanceTx.replaceAuthority(await cg.vault.getSigningKey(arg)).then((r: any) => r.status ?? 'done', (x: any) => `${x.name}: ${String(x.message).replace(/\s+/g, ' ').slice(0, 160)}`), sleep(90_000).then(() => 'no answer in 90 s')])); }
    else if (what === 'midbackup') { const g = new Promise<void>((r) => { given = r; }); void cg.deploy(spec); await g; const b = await cg.makeBackup(); say('backup', [b.ok, b.advice.code]); if (b.ok) fs.writeFileSync(arg, JSON.stringify({ file: await b.file.text(), code: b.code })); process.kill(process.pid, 'SIGKILL'); }
    else if (what === 'restore') { const { file, code } = JSON.parse(fs.readFileSync(arg, 'utf8')), r = await cg.restoreBackup(file, code); say('restore', [r.ok, r.advice.code]); }
  }
  cg.stop(); process.exit(0);
}

// ---------------------------------------------------------------- the wallet, the chain's count and the rounds
async function run(rounds: number) {
  const gql = async (query: string): Promise<any> => ((await (await fetch(INDEXER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }), signal: AbortSignal.timeout(5000) })).json()) as any).data;
  try { await gql('{ block { height } }'); } catch { console.error(`no devnet: ${INDEXER} does not answer. This script starts none.`); process.exit(2); }
  const root = fs.mkdtempSync(path.join(tmpdir(), 'cg-deploy-guard-')), P = await parts();
  const [{ MidnightWalletProvider }, { LedgerTransaction }, { Transaction }, { default: pino }] = await Promise.all([import('@midnightntwrk/testkit-js'), import('@midnightntwrk/midnight-js-types'), import('@midnightntwrk/ledger-v9'), import('pino')]) as any[];
  const w: any = await MidnightWalletProvider.build(pino({ level: 'warn' }), { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: INDEXER, indexerWS: INDEXER_WS, node: NODE_URL, nodeWS: NODE_URL.replace(/^http/, 'ws'), proofServer: PROOF, faucet: undefined }, '0'.repeat(63) + (E.SEED_NO ?? '1'));
  log('wallet: starting and syncing, seed', E.SEED_NO ?? '1'); await w.start(true); log('wallet: ready');
  const hex = (x: any) => ({ era: x.era, hex: Buffer.from(x.serialize()).toString('hex') });
  /** Every deployment the wallet was handed: address -> its transaction id and how often. */
  const given = new Map<string, { id: string; times: number }>(); let onGiven: (() => void) | undefined, balances = 0;
  const server = http.createServer(async (req, res) => {
    try {
      let b = ''; for await (const c of req) b += c; const j = JSON.parse(b || '{}'), tx = (kind: string) => LedgerTransaction.fromBytes(j.era, kind, Buffer.from(j.hex, 'hex'));
      let r: unknown;
      if (req.url === '/keys') r = { coin: String(w.getCoinPublicKey()), enc: String(w.getEncryptionPublicKey()) };
      else if (req.url === '/balance') { balances++; r = hex(await w.balanceTx(tx('Unbound'), j.ttl ? new Date(j.ttl) : undefined)); }
      else {
        const f = tx('Finalized'), t = f.deserialize({ v9: Transaction });
        const deploy = [...t.intents.values()].flatMap((i: any) => i.actions).find((a: any) => a.initialState !== undefined && a.address !== undefined) as any;
        if (deploy) { const a = String(deploy.address), g = given.get(a); given.set(a, { id: String([...t.identifiers()][0]), times: (g?.times ?? 0) + 1 }); }
        const sent = w.submitTx(f); if (deploy) onGiven?.();
        r = { txId: await sent };
      }
      res.end(JSON.stringify(r));
    } catch (e) { log(`wallet: ${req.url} failed: ${String((e as any)?.cause ?? e).replace(/\s+/g, ' ').slice(0, 300)}`); res.statusCode = 500; res.end(JSON.stringify({ error: String(e).slice(0, 400) })); }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${(server.address() as any).port}`;
  const child = (dir: string, env: Record<string, string>, ...steps: string[]) => new Promise<Record<string, any>>((done) => {
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), 'dapp', path.join(root, dir), url, ...steps], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...E, ...env } }); let o = '', err = '';
    onGiven = env.DIE === 'given' ? () => p.kill('SIGKILL') : undefined;
    p.stdout.on('data', (d) => { o += d; }); p.stderr.on('data', (d) => { err += d; });
    p.on('close', (code, signal) => { const r: Record<string, any> = { exit: signal ?? code }; for (const l of o.split('\n')) { const m = /^@ (\S+) (.*)$/.exec(l); if (m) r[m[1]] = JSON.parse(m[2]); } if (code) r.error = err.trim().split('\n').slice(-3).join(' | ').slice(0, 400); done(r); });
  });
  const landed = async (id: string) => { for (let i = 0; i < 60; i++) { const t = (await gql(`{ transactions(offset: { identifier: "${id}" }) { block { height } ... on RegularTransaction { transactionResult { status } } } }`)).transactions?.[0]; if (t) return { height: t.block.height as number, status: t.transactionResult.status as string }; await sleep(1500); } return null; };
  /** The contracts of this round that are on chain. */
  const onChain = async (before: Set<string>) => { const l: { address: string; height: number; times: number }[] = []; for (const [address, g] of given) if (!before.has(address)) { const at = await landed(g.id); if (at?.status === 'SUCCESS' && await P.committee(address)) l.push({ address, height: at.height, times: g.times }); } return l; };
  let bad = 0; const table: Record<string, { rounds: number; ok: number; chain: number; stored: number }> = {};
  const check = (ok: boolean, what: string) => { if (!ok) bad++; log(`${ok ? 'PASS' : 'FAIL'} ${what}`); return ok; };
  const count = (k: string, ok: boolean, chain: number, stored: number) => { const t = table[k] ??= { rounds: 0, ok: 0, chain: 0, stored: 0 }; t.rounds++; t.ok += ok ? 1 : 0; t.chain += chain; t.stored += stored; };
  const only = opt('--only')?.split(','), wants = (k: string) => !only || only.includes(k);
  try {
    const kills = async (at: string, rounds: number) => { for (let i = 1; i <= rounds; i++) {
      const dir = `${at}-${i}`, before = new Set(given.keys()), asked = balances, a = await child(dir, { DIE: at }, 'deploy');
      if (at === 'proving' || at === 'balancing') {
        const b = await child(dir, {}, 'settle=1', 'held='), n = given.size - before.size; // held=: nothing at all
        const ok = a.exit === 'SIGKILL' && n === 0 && balances - asked === (at === 'balancing' ? 1 : 0) && b.recovered?.[0]?.[0] === 'dropped' && b.recovered[0][1] === 'did-not-land' && b.recovered[0][2] === true && b.open === 0 && b.held?.keys === 0 && b.held?.states === 0;
        count(at, ok, n, b.held?.keys ?? -1); check(ok, `${at} ${i}: ${a.exit}; asked the wallet to balance ${balances - asked}x, handed over ${n}x; opened again: ${JSON.stringify(b.recovered)}; keys and states on the device ${b.held?.keys}, ${b.held?.states}${b.error ? ` ${b.error}` : ''}`); continue;
      }
      // opened again: what it knows by itself, then the same button without having heard (even rounds)
      const again = i % 2 === 0, b = await child(dir, {}, 'settle', ...(again ? ['deploy'] : [])), on = await onChain(before), address = on[0]?.address ?? '';
      const c = await child(dir, {}, `held=${address}`, `use=${address}`, ...(i === 1 ? [`manage=${address}`] : []));
      const told = [...(b.recovered ?? []), ...(b.settled ?? [])].some((r: any) => r[0] === 'stored' && r[1] === 'deployed' && r[3] === address);
      const ok = a.exit === 'SIGKILL' && a.deploy === undefined && on.length === 1 && told && b.open === 0 && c.held?.key === "the contract's" && c.held.state === COUNT && c.held.keys === 1 && c.held.states === STATES && c.use?.[0] === true
        && (!again || (b.deploy?.[0] === 'already-done' && b.deploy[2] === address)) && (i !== 1 || !/Error|no answer/.test(String(c.manage)));
      count(at, ok, on.length, c.held?.key === "the contract's" && c.held.state === COUNT ? 1 : 0);
      check(ok, `${at} ${i}: ${a.exit}${a.deploy ? ` ${JSON.stringify(a.deploy)}` : ''}; on chain ${on.map((x) => `${x.address} (block ${x.height}, handed over ${x.times}x)`).join(', ') || 'nothing'}; opened again: ${JSON.stringify([...(b.recovered ?? []), ...(b.settled ?? [])].map((r: any) => r.slice(0, 2)))}, told that address: ${told}; key: ${c.held?.key}, state ${c.held?.state}; a call: ${JSON.stringify(c.use)}${again ? `; deploy() again: ${JSON.stringify(b.deploy?.slice(0, 2))}, not sent` : ''}${i === 1 ? `; replaceAuthority with that key: ${c.manage}` : ''}${b.error || c.error ? ` ${b.error ?? ''} ${c.error ?? ''}` : ''}`);
    } };
    for (const at of ['proving', 'written', 'given', 'stored'].filter(wants)) await kills(at, rounds);
    if (wants('backup')) for (let i = 1; i <= Math.min(rounds, 3); i++) { // a backup made while the bytes are on their way; the device is gone
      const before = new Set(given.keys()), f = path.join(root, `b-${i}.json`), a = await child(`from-${i}`, {}, `midbackup=${f}`); fs.rmSync(path.join(root, `from-${i}`), { recursive: true, force: true });
      const b = await child(`to-${i}`, {}, `restore=${f}`, 'settle'), on = await onChain(before), address = on[0]?.address ?? '', c = await child(`to-${i}`, {}, `held=${address}`, `use=${address}`);
      const ok = a.exit === 'SIGKILL' && a.backup?.[1] === 'backup-made' && b.restore?.[1] === 'restored' && on.length === 1 && b.open === 0 && c.held?.key === "the contract's" && c.held.state === COUNT && c.use?.[0] === true;
      count('backup', ok, on.length, c.held?.key === "the contract's" ? 1 : 0); check(ok, `backup ${i}: made on the way ${JSON.stringify(a.backup)}, the first device deleted; on another: ${JSON.stringify(b.restore)}, then ${JSON.stringify(b.settled?.map((r: any) => r.slice(0, 2)))}; on chain ${on.length}; key: ${c.held?.key}, state ${c.held?.state}; a call: ${JSON.stringify(c.use)}${b.error ? ` ${b.error}` : ''}`);
    }
    if (wants('refused')) { // the wallet refuses; pressed again and accepted
      const before = new Set(given.keys()), s0 = performance.now(), a = await child('refused', { REFUSE: '1' }, 'deploy', 'again', 'settle=1'), s = Math.round((performance.now() - s0) / 1000), on = await onChain(before), c = await child('refused', {}, `held=${on[0]?.address ?? ''}`);
      const ok = a.deploy?.[1] === 'wallet-refused' && a.again?.[0] === 'ok' && on.length === 1 && c.held?.key === "the contract's" && c.held.keys === 1 && c.held.states === STATES; count('refused', ok, on.length, c.held?.keys ?? 0);
      check(ok, `refused: ${JSON.stringify(a.deploy?.slice(0, 2))}, pressed again: ${JSON.stringify(a.again?.slice(0, 1))} (both ${s} s); on chain ${on.length}; keys on the device ${c.held?.keys}`);
    }
    if (wants('gone')) { // written, and the wallet never takes it (TTL 60 s): gone after its TTL
      const before = new Set(given.keys()), a = await child('gone', { DIE: 'written', TTL: '60' }, 'deploy'), s0 = performance.now(), b = await child('gone', { REFUSE: '1', TTL: '60' }, 'settle=240', 'held='), n = given.size - before.size;
      const ok = a.exit === 'SIGKILL' && n === 0 && b.open === 0 && b.settled?.[0]?.[0] === 'dropped' && b.settled[0][1] === 'did-not-land' && b.held?.keys === 0 && b.held?.states === 0; count('gone', ok, n, b.held?.keys ?? -1);
      check(ok, `gone: ${a.exit}; opened again with a locked wallet: ${JSON.stringify(b.recovered?.map((r: any) => r.slice(0, 2)))}, after ${Math.round((performance.now() - s0) / 1000)} s ${JSON.stringify(b.settled?.map((r: any) => r.slice(0, 3)))}; keys and states on the device ${b.held?.keys}, ${b.held?.states}${b.error ? ` ${b.error}` : ''}`);
    }
    if (wants('balancing')) await kills('balancing', Math.min(rounds, 3));
  } finally { server.close(); fs.rmSync(root, { recursive: true, force: true }); }
  for (const [k, t] of Object.entries(table)) log(`${k}: ${t.ok}/${t.rounds} rounds; contracts on chain ${t.chain}; of them with their own key and state on the device ${t.stored}`);
  log(`deploy() on a devnet: ${bad} check(s) failed`);
  const file = opt('--log'); if (file) fs.writeFileSync(file, `${out.join('\n')}\n`);
  process.exit(bad ? 1 : 0);
}

if (args[0] === 'dapp') await dapp(args[1], args[2], args.slice(3));
else if (args[0] === 'run') await run(Number(opt('--rounds') ?? 5));
else { console.error('usage: node test/devnet/deploy-guard.ts run [--rounds 5] [--log FILE]'); process.exit(2); }
