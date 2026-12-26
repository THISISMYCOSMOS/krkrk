// A person's data moved from the official Level store into call-guard's, in real Chromium (NEXT-FEATURES 3, INVARIANTS I180-I182).
// Every round is a browser profile of its own: the app without call-guard joins and makes one call; then the version with call-guard is
// opened. In the rounds with a kill the whole browser gets SIGKILL at a random moment of the move, and is opened again. Then one call.
// Right: the call went with the old secret and count, and the signing key is the old one. Two tabs open at once in every round.
//   node test/adopt.browser.ts [--way adopt|new] [--rounds 20] [--kills 10] [--seed 1] [--log test/logs/adopt-browser.txt]
import http from 'node:http';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { bundle } from './browser-devnet/build.ts';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js');

const here = path.dirname(new URL(import.meta.url).pathname), args = process.argv.slice(2);
const opt = (n: string, d: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const WAY = opt('--way', 'adopt'), ROUNDS = Number(opt('--rounds', '20')), KILLS = Number(opt('--kills', '10')), LOG = opt('--log', '');
let seed = Number(opt('--seed', '1')); const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const T0 = Date.now(), out: string[] = [], log = (s: string) => { const l = `${((Date.now() - T0) / 1000).toFixed(1).padStart(6)}s ${s}`; console.log(l); out.push(l); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const tidy = (dir: string) => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* a helper process of a killed browser still writes there */ } };
const root = fs.mkdtempSync(path.join(tmpdir(), 'cg-adopt-browser-')), b = await bundle(path.join(here, 'adopt.page.ts'));

const landed = new Map<string, number>(); let height = 100, sent: { id: string; secret: string; votes: string }[] = [];
const hash = (h: number) => (h === 0 ? 'ab'.repeat(32) : h === 1 ? 'b1'.repeat(32) : h.toString(16).padStart(64, '0'));
const server = http.createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  const u = new URL(req.url!, 'http://x'); res.setHeader('cache-control', 'no-store');
  if (u.pathname === '/') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><title>app</title><script type="module" src="/loader.js"></script>'); }
  if (u.pathname === '/loader.js' || u.pathname === '/page.js') { res.setHeader('content-type', 'text/javascript'); return res.end(u.pathname === '/page.js' ? b.js : b.loader); }
  if (u.pathname.startsWith('/wasm/') && b.wasm.has(u.pathname.slice(6))) { res.setHeader('content-type', 'application/wasm'); return fs.createReadStream(b.wasm.get(u.pathname.slice(6))!).pipe(res); }
  if (u.pathname === '/submit') { const t = JSON.parse(body); sent.push(t); setTimeout(() => landed.set(t.id, ++height), 100); return res.end('{}'); }
  if (u.pathname === '/graphql') {
    const { query, variables } = JSON.parse(body), data: any = {}; res.setHeader('content-type', 'application/json');
    for (const m of query.matchAll(/(?:(\w+)\s*:\s*)?block\s*(\(offset: \{ height: (\d+) \}\))?\s*\{/g)) { const h = m[3] === undefined ? height : Number(m[3]); data[m[1] ?? 'block'] = { height: h, hash: hash(h), timestamp: h === 1 ? 1_700_000_000_000 : Date.now() }; }
    for (const [k, id] of Object.entries(variables ?? {})) { const h = landed.get(id as string); data[`t${k.slice(1)}`] = h ? [{ block: { height: h }, transactionResult: { status: 'SUCCESS' } }] : []; }
    return res.end(JSON.stringify({ data }));
  }
  res.statusCode = 404; res.end();
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); const origin = `http://localhost:${(server.address() as any).port}/`;

const procs = new Set<ReturnType<typeof spawn>>(); process.on('exit', () => { for (const p of procs) try { p.kill('SIGKILL'); } catch { /* gone */ } });
async function boot(dir: string) {
  const proc = spawn(chromium.executablePath(), ['--headless=new', '--no-sandbox', `--user-data-dir=${dir}`, '--remote-debugging-port=0', '--disable-background-networking', '--disable-component-update', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] }); procs.add(proc);
  const ws = await new Promise<string>((ok, bad) => { let err = ''; proc.stderr!.on('data', (d) => { err += d; const m = /DevTools listening on (ws:\S+)/.exec(err); if (m) ok(m[1]); }); proc.on('exit', () => bad(new Error('chromium exited: ' + err.slice(-300)))); });
  const ctx = (await chromium.connectOverCDP(ws)).contexts()[0];
  /** Until the page says `until`; at: when it said each thing. */
  const open = async (query: string, until: string) => {
    const page = await ctx.newPage(), at: Record<string, number> = {}; let bad = '';
    const said = new Promise<void>((r) => { page.on('console', (m: any) => { const x = /^\[page\] (\w+)/.exec(m.text()); if (x) { at[x[1]] = Date.now(); if (x[1] === until) r(); } }); page.on('pageerror', (e: Error) => { bad = e.message; r(); }); });
    void page.goto(origin + query).catch(() => {}); await said; if (bad) throw new Error(`page: ${bad.slice(0, 200)}`); return { page, at };
  };
  const kill = async () => { const gone = new Promise((r) => (proc.exitCode !== null || proc.signalCode ? r(0) : proc.once('exit', r))); proc.kill('SIGKILL'); await gone; procs.delete(proc); };
  return { open, kill };
}

let good = 0, cutBefore = 0, cutIn = 0, asked = 0; const moves: number[] = [], joins: number[] = [], wrong: string[] = [];
try {
  for (let i = 1; i <= ROUNDS; i++) {
    const dir = path.join(root, `p${i}`), killed = i > ROUNDS - KILLS; let x = await boot(dir); sent = [];
    const v1 = await x.open('?v=1', 'ready'), was = await v1.page.evaluate(() => (window as any).t.was); await v1.page.close();
    let when = '';
    if (killed) {
      // one half from the first line of the new version, one half from the start of join; to a little past its usual end
      const from = i % 2 ? 'opening' : 'moving', of = (from === 'moving' ? joins : moves), span = Math.max(20, ...of) * 1.1, wait = random() * span, p = await x.open(`?v=2&way=${WAY}`, from); await sleep(wait); const said = Object.keys(p.at).pop(); await x.kill();
      when = `, killed ${Math.round(wait)} ms into it (${said})`; if (said === 'moving') cutIn++; else if (said === 'opening') cutBefore++; x = await boot(dir);
    }
    const [p, p2] = await Promise.all([x.open(`?v=2&way=${WAY}`, 'ready'), x.open(`?v=2&way=${WAY}`, 'ready')]); if (!killed) { moves.push(p.at.moved - p.at.opening); joins.push(p.at.moved - p.at.moving); }
    const n = sent.length, r = await p.page.evaluate(() => (window as any).t.vote()), h = await p2.page.evaluate(() => (window as any).t.held()), a = await p.page.evaluate(() => (window as any).t.asked()) + await p2.page.evaluate(() => (window as any).t.asked()); asked += a;
    const call = sent[n], ok = r === 'ok' && sent.length === n + 1 && call.secret === was.secret && call.votes === '2' && h.secret === was.secret && h.votes === '2' && h.key === was.key;
    if (ok) good++; else wrong.push(`round ${i}: call ${r}, votes ${h.votes}, secret ${h.secret === was.secret ? 'the old one' : 'ANOTHER'}, signing key ${h.key === was.key ? 'the old one' : 'ANOTHER'}`);
    log(`${ok ? 'ok   ' : 'WRONG'} round ${i}${when}: call ${r} with votes ${call?.votes}, signing key ${h.key === was.key ? 'kept' : 'LOST'}, asked ${a} time(s) by two tabs`);
    await x.kill(); tidy(dir);
  }
} finally { server.close(); tidy(root); }
for (const l of [moves, joins]) l.sort((a, c) => a - c);
for (const w of wrong) log(w);
log(`way ${WAY}: ${good}/${ROUNDS} right, ${KILLS} of them with the browser killed (${cutIn} inside join, ${cutBefore} while call-guard was opening, ${KILLS - cutIn - cutBefore} just after); opening and moving takes ${moves[moves.length >> 1] ?? '-'} ms, join alone ${joins[joins.length >> 1] ?? '-'} ms (median)`);
if (LOG) fs.writeFileSync(LOG, `${out.join('\n')}\n`);
process.exit(good === ROUNDS ? 0 : 1);
