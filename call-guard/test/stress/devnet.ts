// Stories on a real devnet: real proofs, wallet bytes, node and indexer. Each worker has a funded wallet of its own (genesis seeds 1-3), a contract of its own
// (test/stress/devnet.compact: a landed call leaves its number, twice when it lands twice) and a device that is a process with a folder. The device is ended
// with SIGKILL at a random moment of a call, of steps, of a payment or of a deployment, opened again and pressed again until the answer says that it is done.
// After each story: numbers on the chain = numbers in the private state, no request landed twice, whatever was told as done is there.
//   node test/stress/devnet.ts [--workers 2] [--minutes 4] [--stories 100] [--seed 1] [--log FILE] | grep -v 'INFO\|RPC-CORE'   (the wallet of the testkit writes a line for each of its states)
//   env: DID (this contract compiled: `compact compile test/stress/devnet.compact <DID>`, where node finds this package's node_modules above it; else it is
//        compiled into a temporary folder), INDEXER, NODE_URL, PROOF. It starts no devnet, and stops when less than 6 GB are free (the proof server writes a lot).
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ENV, INDEXER, INDEXER_WS, NIGHT, PROOF, devnetThere, wallet } from '../devnet/connector.ts';
import { onlyBalances } from '../../src/providers.ts';

const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; }, sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), PSID = 'me';
function big(this: any, k: string, v: unknown) { return typeof this[k] === 'bigint' ? `${this[k]}n` : v; } const small = (_k: string, v: unknown) => (typeof v === 'string' && /^\d+n$/.test(v) ? BigInt(v.slice(0, -1)) : v);
async function parts(DID: string) {
  const [{ indexerPublicDataProvider }, { NodeZkConfigProvider }, { httpClientProofProvider }, { CompiledContract }, { ContractState }] = await Promise.all([import('@midnightntwrk/midnight-js-indexer-public-data-provider'), import('@midnightntwrk/midnight-js-node-zk-config-provider'),
    import('@midnightntwrk/midnight-js-http-client-proof-provider'), import('@midnightntwrk/midnight-js-protocol/v9/compact-js'), import('@midnightntwrk/midnight-js-protocol/v9/compact-runtime')]) as any[];
  const app: any = await import(pathToFileURL(path.join(DID, 'contract', 'index.js')).href), zk = new NodeZkConfigProvider(DID), pdp = indexerPublicDataProvider(INDEXER, INDEXER_WS), witnesses = { note: ({ privateState }: any, id: bigint) => [{ log: [...privateState.log, Number(id)] }, id] };
  return { zk, pdp, proof: httpClientProofProvider(PROOF, zk), compiledContract: CompiledContract.make('did', app.Contract).pipe(CompiledContract.withWitnesses(witnesses), CompiledContract.withCompiledFileAssets(DID)),
    /** What the contract at this address holds; null: there is none. */ did: async (address: string): Promise<number[] | null> => { const r: any = await pdp.queryContractState(address); return r ? [...app.ledger(r.contractState.deserialize({ v9: ContractState }).data).did].map(Number) : null; } };
}
interface Wish { id: string; f: 'call' | 'steps' | 'pay' | 'deploy'; numbers: number[] }

// ---------------------------------------------------------------- a device: node devnet.ts device <folder> <wallet url> <DID> <address> <what to press>
async function device(dir: string, url: string, DID: string, address: string, wishes: Wish[]) {
  const [{ startCallGuard }, { FileJournalStore, nodeLiveness }, { memoryLocks }, { LedgerTransaction }, { Level }, P] = await Promise.all([import('../../start/index.ts'), import('../../src/index.ts'), import('../../vault/index.ts'), import('@midnightntwrk/midnight-js-types'), import('level' as string), parts(DID)]) as any[];
  const ask = async (p: string, b?: unknown) => { const r = await fetch(url + p, { method: 'POST', body: JSON.stringify(b ?? {}, big) }), j: any = await r.json(); if (!r.ok) throw new Error(j.error); return j; }, k = await ask('/keys'), hex = (tx: any) => ({ era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex') });
  const w = { supportedEras: ['v9'], getCoinPublicKey: () => k.coin, getEncryptionPublicKey: () => k.enc, submitTx: async (tx: any) => (await ask('/submit', hex(tx))).txId,
    balanceTx: onlyBalances(async (tx: any, ttl?: Date) => { const j = await ask('/balance', { ...hex(tx), ttl: ttl?.toISOString() }); return LedgerTransaction.fromBytes(j.era, 'Finalized', Buffer.from(j.hex, 'hex')); }) };
  const api = { getShieldedAddresses: () => ask('/addresses'), makeTransfer: (outputs: any[], options: any) => ask('/make', { outputs, options }), submitTransaction: async (tx: string) => { await ask('/send', { tx }); } };
  const levels = new Map<string, unknown>(), PW = 'Device-Journal-Pass#2026!', say = (s: string, x: unknown) => console.log(`@ ${s} ${JSON.stringify(x)}`); fs.mkdirSync(dir, { recursive: true });
  process.on('unhandledRejection', (e: any) => { say('wild', String(e?.stack ?? e).slice(0, 400)); });
  const cg: any = await startCallGuard({ backup: 'remind', providers: { zkConfigProvider: P.zk, publicDataProvider: P.pdp, proofProvider: P.proof, walletProvider: w, midnightProvider: w, config: { networkId: 'undeployed', ttlSeconds: 600 } }, name: 'stress-dev', indexerUri: INDEXER, lang: 'en', wallet: api as any, onChange: (rs) => { for (const r of rs) say('row', `${r.advice.code}/${r.outcome}`); } },
    { journal: new FileJournalStore(path.join(dir, 'journal'), PW), deployJournal: new FileJournalStore(path.join(dir, 'deployments'), PW), transferJournal: new FileJournalStore(path.join(dir, 'payments'), PW), liveness: nodeLiveness(), locks: memoryLocks(), password: () => 'Device-Store-Pass#2026!x', levelFactory: (n: string) => { let l = levels.get(n); if (!l) levels.set(n, l = new Level(path.join(dir, `level-${n}`))); return l; }, timing: { waitMs: 45_000 } } as any);
  const spec = { contractAddress: address, privateStateId: PSID, compiledContract: P.compiledContract }; let c: any;
  if (address !== '-') { let j = await cg.join(spec); if (!j.ok && j.advice.code === 'state-missing' && !fs.existsSync(path.join(dir, 'was-here'))) j = await cg.joinAsNew(spec, { log: [] }); if (!j.ok) { say('join', j.advice.code); cg.stop(); process.exit(0); } fs.writeFileSync(path.join(dir, 'was-here'), ''); c = j.contract; }
  console.log('@@ pressing');
  await Promise.all(wishes.map(async (x) => {
    const r = x.f === 'deploy' ? await cg.deploy({ compiledContract: P.compiledContract, privateStateId: x.id, initialPrivateState: { log: [] } }) : x.f === 'pay' ? await cg.transfer({ paymentId: x.id, outputs: [{ kind: 'unshielded', type: NIGHT, value: 1_000n + BigInt(x.numbers[0]), recipient: k.address }] })
      : x.f === 'steps' ? await c.steps(x.id, Object.fromEntries(x.numbers.map((n) => [`s${n}`, (q: any) => q.callTx.act(BigInt(n))]))) : await c.callTx.act(BigInt(x.numbers[0]));
    say(`press:${x.id}`, { ok: r.ok, status: r.status, code: r.advice?.code, address: r.contractAddress, why: r.ok ? undefined : String(r.error?.message ?? '').slice(0, 200) });
  }));
  if (c) say('log', (await cg.vault.forContract(address).get(PSID) as any)?.log ?? null); say('left', (await cg.guard.pending()).entries.filter((e: any) => !e.landed).length); cg.stop(); process.exit(0);
}

// ---------------------------------------------------------------- the workers
async function run() {
  await devnetThere(); const WORKERS = Math.min(3, Number(opt('--workers') ?? 2)), UNTIL = Date.now() + Number(opt('--minutes') ?? 4) * 60_000, MOST = Number(opt('--stories') ?? 1e9), SEED = Number(opt('--seed') ?? 1), t0 = Date.now(), file = opt('--log');
  const log = (s: string) => { const l = `${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s ${s}`; console.log(l); if (file) fs.appendFileSync(file, `${l}\n`); }, free = () => { const s = fs.statfsSync('/'); return s.bavail * s.bsize / 1e9; }, freeAt = free();
  const root = fs.mkdtempSync(path.join(tmpdir(), 'cg-stress-devnet-')); process.on('exit', () => { fs.rmSync(root, { recursive: true, force: true }); }); let DID = process.env.DID ?? '';
  if (!DID) { fs.symlinkSync(path.resolve(import.meta.dirname, '../../node_modules'), path.join(root, 'node_modules'), 'dir'); DID = path.join(root, 'did'); execFileSync('compact', ['compile', path.join(import.meta.dirname, 'devnet.compact'), DID], { stdio: 'ignore' }); }
  const { indexerChain } = await import('../../src/index.ts'), { loadSdk } = await import('../../src/guard.ts'), { LedgerTransaction } = await import('@midnightntwrk/midnight-js-types') as any, P = await parts(DID), chain = indexerChain(INDEXER), sdk = await loadSdk();
  let told = 0, red = 0; const sum = { kills: 0, presses: 0, landed: 0 }, at: Record<string, number> = {};
  const worker = async (n: number) => {
    let rnd = (SEED * 7919 + n * 104729) % 2147483647; const random = () => { rnd = (rnd * 48271) % 2147483647; return rnd / 2147483647; }; for (let i = 0; i < 5; i++) random();
    const { w, api } = await wallet(String(n)), sha = (b: Uint8Array | Buffer) => createHash('sha256').update(b).digest('hex'), native = new Map<string, unknown>(), left = new Map<string, { wishes: string[]; ids: string[]; landed?: boolean }>(); let made: unknown, now: string[] = [], onStage: (s: string) => void = () => {};
    const fin = w.wallet.finalizeRecipe.bind(w.wallet); let line: Promise<unknown> = Promise.resolve(); w.wallet.finalizeRecipe = async (x: unknown) => (made = await fin(x)); const alone = <T>(f: () => Promise<T>): Promise<T> => { const p = line.then(f, f); line = p.catch(() => {}); return p; }; // (one after the other: `made` is of the one that asked)
    const handed = async (bytes: Buffer, era: string) => { const h = sha(bytes); if (!left.has(h)) { const wishes = [...now]; left.set(h, { wishes, ids: sdk.inspect(await sdk.fromBytes!(bytes, era as any)).txIds }); } };
    const server = http.createServer(async (req, res) => {
      try {
        let s = ''; for await (const c of req) s += c; const j = JSON.parse(s || '{}', small), bytes = Buffer.from(j.hex ?? j.tx ?? '', 'hex'); let r: any = {};
        if (req.url === '/keys') r = { coin: String(w.getCoinPublicKey()), enc: String(w.getEncryptionPublicKey()), address: (await api.getUnshieldedAddress()).unshieldedAddress }; else if (req.url === '/addresses') r = await api.getShieldedAddresses();
        else if (req.url === '/balance') { onStage('asked'); r = await alone(async () => { const x = await w.balanceTx(LedgerTransaction.fromBytes(j.era, 'Unbound', bytes), j.ttl ? new Date(j.ttl) : undefined), out = Buffer.from(x.serialize()); native.set(sha(out), made); return { era: x.era, hex: out.toString('hex') }; }); onStage('answered'); }
        else if (req.url === '/make') { onStage('asked'); r = await alone(async () => { const x = await api.makeTransfer(j.outputs, j.options); native.set(sha(Buffer.from(x.tx, 'hex')), made); return x; }); onStage('answered'); }
        else if (req.url === '/submit') { await handed(bytes, j.era); onStage('handed'); r = { txId: await w.submitTx(LedgerTransaction.fromBytes(j.era, 'Finalized', bytes)) }; onStage('sent'); } else if (req.url === '/send') { await handed(bytes, 'v9'); onStage('handed'); await api.submitTransaction(j.tx); onStage('sent'); }
        res.end(JSON.stringify(r, big));
      } catch (e) { log(`  (worker ${n}: ${req.url} failed: ${String((e as any)?.stack ?? e).slice(0, 300)} ${String((e as any)?.cause ?? '').slice(0, 300)})`); res.statusCode = 500; res.end(JSON.stringify({ error: String(e).slice(0, 400) })); }
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${(server.address() as any).port}`, dir = path.join(root, `w${n}`); let address = '-', number = 0, wishes: Wish[] = []; const doneNumbers: number[] = [];
    const dev = (xs: Wish[], kill?: { stage: string; ms: number }) => new Promise<Record<string, any>>((done) => {
      now = xs.map((x) => x.id); const p = spawn(process.execPath, [fileURLToPath(import.meta.url), 'device', dir, url, DID, address, JSON.stringify(xs)], { stdio: ['ignore', 'pipe', 'pipe'], env: process.env }); let o = '', err = '', armed = false, stood = setTimeout(() => { err = 'no answer in 400 s'; p.kill('SIGKILL'); }, 400_000);
      const die = () => { if (!armed && kill) { armed = true; setTimeout(() => p.kill('SIGKILL'), kill.ms); } }; onStage = (s) => { if (s === kill?.stage) die(); };
      p.stdout.on('data', (d) => { o += d; if (kill?.stage === 'pressing' && /@@ pressing/.test(o)) die(); }); p.stderr.on('data', (d) => { err += d; });
      p.on('close', (code, signal) => { clearTimeout(stood); onStage = () => {}; const r: Record<string, any> = { exit: signal ?? code, killed: signal === 'SIGKILL' && armed, rows: [] }; for (const l of o.split('\n')) { const m = /^@ (\S+) (.*)$/.exec(l); if (m) { if (m[1] === 'row') r.rows.push(JSON.parse(m[2])); else r[m[1]] = JSON.parse(m[2]); } } if (!r.killed && (code || signal)) r.error = err.trim().split('\n').slice(-4).join(' | ').slice(0, 500); done(r); });
    });
    log(`worker ${n}: its wallet is ready`);
    for (let k = 0; Date.now() < UNTIL && told < MOST; k++) {
      if (free() < 6) { log('less than 6 GB are free: stop'); break; }
      const f = address === '-' ? 'deploy' as const : (['call', 'call', 'steps', 'pay', 'pay', 'deploy'] as const)[Math.floor(random() * 6)], one = (g: Wish['f']): Wish => ({ id: `${g}-${n}-${k}-${Math.floor(random() * 1e6)}`, f: g, numbers: g === 'steps' ? [++number, ++number] : [++number] }), xs = [one(f)]; if (address !== '-' && random() < 0.3) xs.push(one(f === 'pay' ? 'call' : 'pay')); wishes.push(...xs);
      const bad: string[] = [], says: string[] = []; let open = [...xs], got: Record<string, any> = {}; const kills = 1 + Math.floor(random() * 2);
      for (let t = 0; t < 14 && open.length; t++) {
        const kill = t < kills ? { stage: ['pressing', 'asked', 'answered', 'handed', 'handed', 'sent'][Math.floor(random() * 6)], ms: Math.floor(random() * (random() < 0.5 ? 60 : 4_000)) } : undefined; got = await dev(open, kill); sum.presses += open.length;
        if (got.killed) { sum.kills++; at[kill!.stage] = (at[kill!.stage] ?? 0) + 1; says.push(`killed ${kill!.ms} ms after "${kill!.stage}"`); } else if (got.error) { bad.push(`the device: ${got.error}`); break; } if (got.wild) bad.push(`a rejection that nobody took: ${got.wild}`);
        for (const x of [...open]) { const r = got[`press:${x.id}`]; if (!r) continue; says.push(`${x.f} ${r.ok ? 'ok' : `${r.status}/${r.code}`}`); if (r.ok || r.status === 'already-done') { if (r.address && address === '-') address = r.address; open = open.filter((y) => y !== x); if (x.f !== 'pay' && x.f !== 'deploy') doneNumbers.push(...x.numbers); } } if (got.join) says.push(`join ${got.join}`);
        if (open.length && !got.killed) await sleep(Math.min(20_000, 3_000 * t));
      }
      for (const x of open) if (!bad.length) bad.push(`a dead end: ${x.id} is not done`);
      // what landed: every transaction the wallet was handed, asked of the indexer; the contract; the private state
      await sleep(8_000); for (const t of left.values()) t.landed ||= (await chain.observe(t.ids)).found !== undefined && !!(await chain.observe(t.ids)).found; const there = address === '-' ? [] : (await P.did(address)) ?? [], twice = there.filter((x, i) => there.indexOf(x) !== i); if (twice.length) bad.push(`landed twice: ${twice}`);
      for (const x of xs) if (x.f === 'pay' || x.f === 'deploy') { const c = [...left.values()].filter((t) => t.landed && t.wishes.includes(x.id)).length - (xs.length > 1 ? xs.filter((y) => y !== x).reduce((a, y) => a + (y.f === 'steps' ? y.numbers.length : 1), 0) : 0); if (c !== 1) bad.push(`${x.id} took effect ${c} times`); }
      const mine = address === '-' ? null : (await dev([])).log; if (mine && JSON.stringify([...mine].sort()) !== JSON.stringify([...there].sort())) bad.push(`the private state holds ${mine}, the chain ${there}`); for (const x of doneNumbers) if (!there.includes(x)) bad.push(`${x} was told as done, and the chain has it not`);
      for (const [h, tx] of native) if (!left.has(h)) await w.wallet.revertTransaction(tx).catch(() => {}); native.clear(); sum.landed += there.length ? 1 : 0; told++; if (bad.length) red++;
      log(`${bad.length ? 'RED' : 'ok '} worker ${n} story ${k} ${xs.map((x) => x.f).join('+')}: ${says.join(', ')}${bad.length ? ` WRONG ${bad.join('; ')}` : ''}`); if (address === '-') break;
    }
    server.close(); server.closeAllConnections();
  };
  await Promise.all(Array.from({ length: WORKERS }, (_, i) => worker(i + 1).catch((e) => { red++; log(`worker ${i + 1} stopped: ${String(e?.stack ?? e).slice(0, 500)}`); })));
  log(`devnet: ${told} stories by ${WORKERS} wallets, ${sum.presses} presses, ${sum.kills} times SIGKILL (${JSON.stringify(at)}), ${red} red; disk ${(freeAt - free()).toFixed(2)} GB used, ${free().toFixed(1)} GB free`); process.exit(red ? 1 : 0);
}
void ENV;
if (args[0] === 'device') await device(args[1], args[2], args[3], args[4], JSON.parse(args[5])); else await run();
