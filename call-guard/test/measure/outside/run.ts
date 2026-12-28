// Criterion 7: apps that are not ours, with call-guard put in by its documents, killed at moments nobody chose. One round: the app is opened and its button pressed, and the
// process gets SIGKILL at a moment drawn from the commit's hash; opened again, it settles, and the button is pressed until the app has moved on. Everything on a real devnet
// (proofs, blocks), so a round here is more than the fake chain that criteria V6 asks for.
//   node test/measure/outside/run.ts <bboard|battleship> --rounds 5 --from 1 --out DIR        env: SEED_NO, INDEXER, NODE_URL, PROOF
// lost: a call that was handed over and is not told, or the private state is another one.  twice: more calls landed than were pressed for.  next: the press after the cut went through.
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import WebSocket from 'ws';
import { pin } from '../pin.ts';

(globalThis as any).WebSocket ??= WebSocket;
const E = process.env, HERE = import.meta.dirname, INDEXER = E.INDEXER ?? 'http://127.0.0.1:8088/api/v4/graphql', INDEXER_WS = `${INDEXER.replace(/^http/, 'ws')}/ws`, NODE_URL = E.NODE_URL ?? 'http://127.0.0.1:9944', PROOF = E.PROOF ?? 'http://127.0.0.1:6300';
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const APPS = {
  bboard: { repo: E.BBOARD ?? '/home/user/probe-src/example-bboard', commit: '28b5603602e62934edabdcf027ff180968b7cdf7', take: ['contract/src', 'api/src'], sub: '', entry: 'bboard.ts', cls: 'Board', zk: 'contract/src/managed/bboard', diff: 'test/measure/outside/bboard.diff' },
  battleship: { repo: E.BATTLESHIP ?? '/home/user/probe-src/midnight-examples', commit: '6f9cd9dfc1b567bfa3d61418ad24f545b14c3ec6', take: ['examples/battleship/contract'], sub: 'examples/battleship', entry: 'battleship.ts', cls: 'Hotseat', zk: 'contract/managed/battleship', diff: 'test/measure/outside/battleship.ts' },
} as const;
type Name = keyof typeof APPS;

/** What was put into the app: the hash of the diff and of the file that is added. */
export const integration = (name: Name): string => createHash('sha256').update([...new Set([path.basename(APPS[name].diff), APPS[name].entry])].map((f) => readFileSync(path.join(HERE, f), 'utf8')).join('\n')).digest('hex');

/** The app at its commit, with the integration, bundled beside the packed call-guard so that its imports find that one. */
async function prepare(name: Name): Promise<{ file: string; zk: string }> {
  const a = APPS[name], p = await pin(), dir = path.join(p.dir, '../../..', 'outside', `${name}-${integration(name).slice(0, 8)}`), root = path.join(dir, a.sub), file = path.join(dir, 'app.mjs'), zk = path.join(root, a.zk), lock = `${dir}.lock`; mkdirSync(path.dirname(dir), { recursive: true });
  for (let i = 0; !existsSync(file); i++) { try { mkdirSync(lock); } catch { if (i > 200) throw new Error(`${lock} is left over`); await sleep(1000); continue; }
    try {
      rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); execFileSync('tar', ['-x', '-C', dir], { input: execFileSync('git', ['-C', a.repo, 'archive', a.commit, ...a.take], { maxBuffer: 1 << 30 }) });
      if (a.diff.endsWith('.diff')) execFileSync('patch', ['-p1', '-s', '-d', dir, '-i', path.join(HERE, path.basename(a.diff))]);
      if (!existsSync(zk)) { const built = path.join(a.repo, a.sub, a.zk); if (existsSync(built)) cpSync(built, zk, { recursive: true }); else { const c = E.COMPACTC ?? '/tmp/compactc-dl/compactc'; const src = path.join(root, `contract/src/${name}.compact`); execFileSync(c, [src, zk], { stdio: 'inherit', env: { ...E, PATH: `${path.dirname(c)}:${E.PATH}` } }); } }
      mkdirSync(path.join(root, 'src'), { recursive: true }); copyFileSync(path.join(HERE, a.entry), path.join(root, 'src', 'hotseat.ts')); const { build } = await import('esbuild');
      await build({ entryPoints: [path.join(root, 'src', 'hotseat.ts')], bundle: true, platform: 'node', format: 'esm', target: 'node22', packages: 'external', outfile: `${file}.part`, logLevel: 'warning', allowOverwrite: true }); copyFileSync(`${file}.part`, file);
    } finally { rmSync(lock, { recursive: true, force: true }); }
  }
  return { file, zk };
}

/** The wallet stands outside the app's process, like an extension: balances and submits what it is given. */
export async function walletServer(): Promise<{ url: string; handed(): number; stop(): Promise<void> }> {
  const { MidnightWalletProvider } = await import('@midnightntwrk/testkit-js') as any, { LedgerTransaction } = await import('@midnightntwrk/midnight-js-types') as any, pino = (await import('pino')).default;
  const w: any = await MidnightWalletProvider.build(pino({ level: 'warn' }), { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: INDEXER, indexerWS: INDEXER_WS, node: NODE_URL, nodeWS: NODE_URL.replace(/^http/, 'ws'), proofServer: PROOF, faucet: undefined }, '0'.repeat(63) + (E.SEED_NO ?? '1')); await w.start(true);
  const hex = (x: any) => ({ era: x.era, hex: Buffer.from(x.serialize()).toString('hex') }); let handed = 0;
  const server = http.createServer(async (q, res) => { try { let b = ''; for await (const c of q) b += c; const j = JSON.parse(b || '{}'), tx = (kind: string) => LedgerTransaction.fromBytes(j.era, kind, Buffer.from(j.hex, 'hex')); if (q.url === '/submit') handed++;
    res.end(JSON.stringify(q.url === '/keys' ? { coin: String(w.getCoinPublicKey()), enc: String(w.getEncryptionPublicKey()) } : q.url === '/balance' ? hex(await w.balanceTx(tx('Unbound'), j.ttl ? new Date(j.ttl) : undefined)) : { txId: await w.submitTx(tx('Finalized')) })); } catch (e) { res.statusCode = 500; res.end(JSON.stringify({ error: String((e as any)?.cause?.cause ?? e).slice(0, 400) })); } });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); return { url: `http://127.0.0.1:${(server.address() as any).port}`, handed: () => handed, stop: async () => { server.close(); await w.stop().catch(() => {}); } };
}
/** What the app's process has of it: midnight-js providers over the devnet. */
export async function providersOf(wallet: string, zk: string): Promise<any> {
  const [{ indexerPublicDataProvider }, { NodeZkConfigProvider }, { httpClientProofProvider }, { LedgerTransaction }] = await Promise.all([import('@midnightntwrk/midnight-js-indexer-public-data-provider'), import('@midnightntwrk/midnight-js-node-zk-config-provider'), import('@midnightntwrk/midnight-js-http-client-proof-provider'), import('@midnightntwrk/midnight-js-types')]) as any[];
  const ask = async (p: string, b?: unknown) => { const r = await fetch(wallet + p, { method: 'POST', body: JSON.stringify(b ?? {}) }), j: any = await r.json(); if (!r.ok) throw new Error(j.error); return j; }, hex = (tx: any) => ({ era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex') });
  const k = await ask('/keys'), zkConfigProvider = new NodeZkConfigProvider(zk), w = { supportedEras: ['v9'], getCoinPublicKey: () => k.coin, getEncryptionPublicKey: () => k.enc, balanceTx: async (tx: any, ttl?: Date) => { const j = await ask('/balance', { ...hex(tx), ttl: ttl?.toISOString() }); return LedgerTransaction.fromBytes(j.era, 'Finalized', Buffer.from(j.hex, 'hex')); }, submitTx: async (tx: any) => (await ask('/submit', hex(tx))).txId };
  return { publicDataProvider: indexerPublicDataProvider(INDEXER, INDEXER_WS), zkConfigProvider, proofProvider: httpClientProofProvider(PROOF, zkConfigProvider), walletProvider: w, midnightProvider: w, config: { networkId: 'undeployed', ttlSeconds: 600 } };
}

// ---------------------------------------------------------------- the app's process
async function page(name: Name, file: string, zk: string, dir: string, wallet: string, address: string, mode: string) {
  const app = await import(pathToFileURL(file).href) as any, say = (s: string, x: unknown = true) => console.log(`@ ${s} ${JSON.stringify(x)}`), providers = await providersOf(wallet, zk);
  const secrets = JSON.parse(readFileSync(path.join(dir, 'secrets.json'), 'utf8')), s = await app[APPS[name].cls].open({ providers, indexerUri: INDEXER, dir: path.join(dir, 'data'), secrets, onChange: (rs: any[]) => { for (const r of rs) say('told', r.advice.code); } });
  if (mode === 'begin') { say('address', await s.begin()); say('secret', createHash('sha256').update(JSON.stringify(await s.secret())).digest('hex')); say('progress', await s.progress()); await s.close(); process.exit(0); }
  say('opened', s.recovered.map((r: any) => r.advice.code)); await s.join(address); const press = async () => { const from = await s.progress(); say('press', from); const r = await s.press(); say('end', r.ok ? 'ok' : `${r.status} ${r.advice.code}`); return { r, from }; };
  if (mode === 'cut') { await press(); setInterval(() => {}, 1000); return; }
  let r: any, silent = 0; for (let i = 0; i < 12 && !r?.ok; i++) { ({ r } = await press()); if (r.ok) break; if (!r.advice?.text) silent++; for (let n = 0; n < 60 && r.advice.kind === 'auto' && (await s.recover()).some((x: any) => x.advice.kind === 'auto'); n++) await sleep(3000); if (r.advice.kind !== 'auto') await sleep(1000); }
  say('next', !!r?.ok); say('silent', silent); say('secret', createHash('sha256').update(JSON.stringify(await s.secret())).digest('hex')); say('progress', await s.progress()); await s.close(); process.exit(0);
}

// ---------------------------------------------------------------- the wallet, the killer and the judge
async function main(name: Name, rounds: number, from: number, out: string) {
  const { file, zk } = await prepare(name), root = mkdtempSync(path.join(tmpdir(), `cg-outside-${name}-`)), commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: HERE, encoding: 'utf8' }).trim();
  const { newRecoveryCode } = await import(path.join((await pin()).dist, 'start/node.js')), W = await walletServer(), url = W.url, mod = name === 'battleship' ? 4 : 1 << 30;
  const secrets = Object.fromEntries(await Promise.all(['player1', 'player2'].map(async (p) => [p, { password: `Store-Password-${p}-2026!`, recoveryCode: await newRecoveryCode(), backupDir: path.join(root, 'backup', p) }]))); writeFileSync(path.join(root, 'secrets.json'), JSON.stringify(secrets)); for (const p of ['player1', 'player2']) mkdirSync(path.join(root, 'backup', p), { recursive: true });
  const run = (address: string, mode: string, killAt?: number) => new Promise<Record<string, any>>((done) => { const p: ChildProcess = spawn(process.execPath, [import.meta.filename, 'page', name, file, zk, root, url, address, mode], { stdio: ['ignore', 'pipe', 'pipe'] }), r: Record<string, any> = { told: [], ends: [] }; let err = '', pressed = 0, timer: NodeJS.Timeout | undefined, buf = '';
    const limit = setTimeout(() => { r.late = true; p.kill('SIGKILL'); }, 420_000); p.stderr!.on('data', (d) => { err += d; });
    p.stdout!.on('data', (d) => { buf += d; let i: number; while ((i = buf.indexOf('\n')) >= 0) { const m = /^@ (\S+) (.*)$/.exec(buf.slice(0, i)); buf = buf.slice(i + 1); if (!m) continue; const v = JSON.parse(m[2]); if (m[1] === 'press') { r.presses = (r.presses ?? 0) + 1; r.from ??= v; pressed = Date.now(); if (killAt !== undefined) timer = setTimeout(() => p.kill('SIGKILL'), killAt); } else if (m[1] === 'end') { r.ends.push(v); r.ms = Date.now() - pressed; } else if (m[1] === 'told') r.told.push(v); else r[m[1]] = v; } });
    p.on('close', (code, signal) => { clearTimeout(limit); clearTimeout(timer); r.exit = signal ?? code; if (code) r.error = err.trim().split('\n').filter((l) => !/^\s+at /.test(l)).slice(-4).join(' | ').slice(0, 400); done(r); }); });
  try {
    const b = await run('-', 'begin'); if (!b.address) throw new Error(`the app did not begin: ${JSON.stringify(b)}`); let usual = 20_000; console.log(`${name} at ${b.address}, seed ${commit}`);
    for (let n = from; n < from + rounds; n++) {
      const draw = parseInt(createHash('sha256').update(`${commit} ${name} ${n}`).digest('hex').slice(0, 8), 16) / 2 ** 32, at = Math.round(draw * usual), h0 = W.handed(), a = await run(b.address, 'cut', at), h1 = W.handed(), c = await run(b.address, 'again'); if (c.ms > 5000) usual = Math.min(60_000, c.ms); // (as long as the last whole press took)
      const moved = c.progress === undefined || a.from === undefined ? -1 : (c.progress - a.from + mod) % mod, most = 1 + (c.presses ?? 0), row = { app: name, n, killedAfterMs: at, handedBefore: h1 - h0, handed: W.handed() - h0, cut: a.ends.length ? 'after the answer' : h1 > h0 ? 'handed over' : 'before', opened: c.opened, said: c.ends, moved, lost: c.secret !== b.secret || moved < 1 ? 1 : 0, twice: moved > most || moved > 2 ? 1 : 0, nextOk: c.next === true ? 1 : 0, silent: c.silent ?? 0, ...(c.error || c.late ? { error: c.error ?? 'over 7 minutes' } : {}), ...(a.exit !== 'SIGKILL' ? { cutError: a.error ?? a.exit } : {}) };
      appendFileSync(path.join(out, `${name}.jsonl`), `${JSON.stringify(row)}\n`); console.log(`ROUND ${JSON.stringify(row)}`);
    }
  } finally { await W.stop(); rmSync(root, { recursive: true, force: true }); }
  process.exit(0);
}
if (import.meta.main) { const [a, ...r] = process.argv.slice(2), opt = (k: string, d: string) => { const i = r.indexOf(k); return i >= 0 ? r[i + 1] : d; };
  if (a === 'page') await page(r[0] as Name, r[1], r[2], r[3], r[4], r[5], r[6]); else if (a in APPS) { mkdirSync(opt('--out', tmpdir()), { recursive: true }); await main(a as Name, Number(opt('--rounds', '5')), Number(opt('--from', '1')), opt('--out', tmpdir())); } else { console.error('bboard | battleship'); process.exit(2); } }
