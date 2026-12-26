// deploy() of the start path in real Chromium (INVARIANTS I54, I60-I65): IndexedDB, Web Locks and the device secret are the
// browser's own, a "device" is a browser profile that is killed with SIGKILL; the chain, the wallet and midnight-js are fakes.
//   PLAYWRIGHT_PATH=/opt/node-tools/node_modules/playwright/index.js node test/deploy.browser.ts
import http from 'node:http';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { bundle } from './browser-devnet/build.ts';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js');

const here = path.dirname(new URL(import.meta.url).pathname), root = fs.mkdtempSync(path.join(tmpdir(), 'cg-deploy-browser-'));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let passed = 0; const ok = (s: string) => { passed++; console.log(`ok ${s}`); };
const b = await bundle(path.join(here, 'deploy.page.ts'));

// ---- the chain: a transaction lands when the test says so; a contract is there once its transaction landed
const GENESIS = 'ab'.repeat(32), landed = new Map<string, number>(), handed: { id: string; address?: string }[] = [], contracts = new Set<string>(), made = new Map<string, string>();
let height = 100, hold = false, waiting: { id: string; address?: string }[] = [];
const land = (t: { id: string; address?: string }) => { landed.set(t.id, ++height); if (t.address) contracts.add(t.address); };
const release = () => { hold = false; for (const t of waiting.splice(0)) land(t); };
const server = http.createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  const u = new URL(req.url!, 'http://x'); res.setHeader('cache-control', 'no-store');
  if (u.pathname === '/') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><title>app</title><body></body><script type="module" src="/loader.js"></script>'); }
  if (u.pathname === '/loader.js' || u.pathname === '/page.js') { res.setHeader('content-type', 'text/javascript'); return res.end(u.pathname === '/page.js' ? b.js : b.loader); }
  if (u.pathname.startsWith('/wasm/') && b.wasm.has(u.pathname.slice(6))) { res.setHeader('content-type', 'application/wasm'); return fs.createReadStream(b.wasm.get(u.pathname.slice(6))!).pipe(res); }
  if (u.pathname === '/submit') { const t = JSON.parse(body); if (!handed.some((x) => x.id === t.id)) { handed.push(t); if (hold) waiting.push(t); else setTimeout(() => land(t), 200); } return res.end('{}'); }
  if (u.pathname === '/contract') return res.end(JSON.stringify(contracts.has(JSON.parse(body))));
  if (u.pathname === '/made') { const { address, key } = JSON.parse(body); if (key) made.set(address, key); return res.end(JSON.stringify(made.get(address) ?? null)); }
  if (u.pathname === '/graphql') {
    const { query, variables } = JSON.parse(body); res.setHeader('content-type', 'application/json');
    const data: any = {}, at = (o: string) => { const n = /height: (\d+)/.exec(o); return n ? Number(n[1]) : height; };
    for (const m of query.matchAll(/(?:(\w+)\s*:\s*)?block\s*(\(offset: \{ height: \d+ \}\))?\s*\{/g)) { const h = at(m[2] ?? ''); data[m[1] ?? 'block'] = { height: h, hash: h === 0 ? GENESIS : h.toString(16).padStart(64, '0'), timestamp: h === 1 ? 1_700_000_000_000 : Date.now() }; }
    for (const [k, id] of Object.entries(variables ?? {})) { const h = landed.get(id as string); data[`t${k.slice(1)}`] = h ? [{ block: { height: h }, transactionResult: { status: 'SUCCESS' } }] : []; }
    return res.end(JSON.stringify({ data }));
  }
  res.statusCode = 404; res.end();
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); const origin = `http://localhost:${(server.address() as any).port}/`;

const procs = new Set<ReturnType<typeof spawn>>(); process.on('exit', () => { for (const p of procs) p.kill('SIGKILL'); });
async function boot(name: string) {
  const proc = spawn(chromium.executablePath(), ['--headless=new', '--no-sandbox', `--user-data-dir=${path.join(root, name)}`, '--remote-debugging-port=0', '--disable-background-networking', '--disable-component-update', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] }); procs.add(proc);
  const ws = await new Promise<string>((yes, no) => { let e = ''; proc.stderr!.on('data', (d) => { e += d; const m = /DevTools listening on (ws:\S+)/.exec(e); if (m) yes(m[1]); }); proc.on('exit', () => no(new Error(e.slice(-300)))); });
  const ctx = (await chromium.connectOverCDP(ws)).contexts()[0];
  const tab = async () => { const p = await ctx.newPage(); p.on('pageerror', (e: Error) => console.log(`   [pageerror] ${e.message}`)); await p.goto(origin); await p.waitForFunction(() => (window as any).t?.ready, undefined, { timeout: 30_000 }); return p; };
  return { tab, kill: async () => { const gone = new Promise((r) => proc.once('exit', r)); proc.kill('SIGKILL'); await gone; procs.delete(proc); } };
}
const run = (p: any, f: string, ...a: unknown[]) => p.evaluate(([f, a]: [string, unknown[]]) => (window as any).t[f](...a), [f, a]);
const until = async (is: () => Promise<boolean> | boolean, what: string) => { for (let i = 0; i < 300; i++) { if (await is()) return; await sleep(50); } assert.fail(what); };

try {
  for (const plain of [false, true]) {
    const name = plain ? 'plain' : 'state'; let A = await boot(name), p = await A.tab();
    const first = await run(p, 'deploy', plain); assert.deepEqual([first.ok, contracts.has(first.contractAddress)], [true, true]); assert.deepEqual(await run(p, 'held', first.contractAddress), { key: 'its own', state: !plain });
    // handed over, the browser dies, it lands, opened again
    hold = true; const n = handed.length; void run(p, 'deploy', plain).catch(() => {}); await until(() => handed.length > n, 'handed over'); const at = handed[n].address!; await A.kill();
    release(); A = await boot(name); p = await A.tab();
    await until(async () => (await run(p, 'told')).some((r: any) => r.code === 'deployed' && r.address === at), 'told of the deployment'); assert.deepEqual(await run(p, 'held', at), { key: 'its own', state: !plain });
    const held = await run(p, 'deploy', plain); assert.deepEqual([held.ok, held.status, held.contractAddress, handed.length], [false, 'already-done', at, n + 1]);
    // two tabs: one at a time; a proof that never answers is told and can be stopped from its page, the late answer sends nothing
    const q = await A.tab(); await run(p, 'stall', true); const slow = run(p, 'deploy', plain); await until(() => run(p, 'canCancel'), 'cancel offered'); assert.equal((await run(q, 'deploy', plain)).code, 'previous-call-open');
    await run(p, 'cancel'); assert.equal((await slow).code, 'cancelled'); await run(p, 'stall', false); await sleep(300); assert.equal(handed.length, n + 1);
    const again = await run(q, 'deploy', plain); assert.equal(again.ok, true); assert.equal(handed.length, n + 2); await A.kill();
    ok(`${plain ? 'without' : 'with'} private state: deployed; browser killed after the hand-over: told the address, the key is the contract's own,${plain ? '' : ' the state whole (a Map, a Set, a Date, a Buffer, bytes of another kind, Infinity: I235),'} the next press held once; two tabs one at a time; a stalled one cancelled, then deployed again without a reload`);
  }
  console.log(`deploy browser: ${passed} ok`);
} finally { for (const p of procs) p.kill('SIGKILL'); server.close(); await sleep(200); fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
process.exit(0);
