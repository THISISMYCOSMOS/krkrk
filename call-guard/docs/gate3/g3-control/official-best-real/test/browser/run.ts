// Real Chrome, real IndexedDB, real page reloads and a real browser kill. The chain is faked by this
// server so that it survives the page. Run: npm run test:browser
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import assert from 'node:assert/strict';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';

const DIST = '/tmp/dps-browser-dist';
const root = join(import.meta.dirname, '..', '..');
const b = spawnSync('npx', ['vite', 'build', '-c', 'test/browser/vite.config.ts'], { cwd: root, encoding: 'utf8' });
if (b.status !== 0) throw new Error(`vite build failed: ${b.stderr}`);

// --- fake node + indexer ---------------------------------------------------------------
const mempool = new Map<string, string>();
const blocks = new Map<string, number>();
let autoMine = true;
let submits = 0;
const mine = () => {
  for (const id of mempool.keys()) blocks.set(id, blocks.size + 1);
  mempool.clear();
};
setInterval(() => autoMine && mine(), 200);
const idOf = (hex: string) => `00${hex.slice(0, 62).padEnd(62, '0')}`;
const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url!, 'http://x');
  if (url.pathname === '/chain/submit') {
    let body = '';
    for await (const c of req) body += c;
    const { hex } = JSON.parse(body) as { hex: string };
    const id = idOf(hex);
    submits++;
    res.setHeader('content-type', 'application/json');
    if (mempool.has(id) || blocks.has(id)) return res.end(JSON.stringify({ error: 'already imported' }));
    mempool.set(id, hex);
    return res.end(JSON.stringify({ id }));
  }
  if (url.pathname.startsWith('/chain/tx/')) {
    const id = url.pathname.slice('/chain/tx/'.length);
    const h = blocks.get(id);
    if (h === undefined) return void res.writeHead(404).end('{}');
    res.setHeader('content-type', 'application/json');
    return res.end(JSON.stringify({ txId: id, identifiers: [id], status: 'SucceedEntirely', blockHeight: h, era: 'v9' }));
  }
  const file = join(DIST, url.pathname === '/' ? 'index.html' : url.pathname);
  if (!existsSync(file)) return void res.writeHead(404).end();
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;

// --- browser -----------------------------------------------------------------------------
const profileDir = mkdtempSync(join(tmpdir(), 'dps-chrome-'));
const launch = () =>
  puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, userDataDir: profileDir, args: ['--no-sandbox'] });
const open = async (browser: Browser): Promise<Page> => {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('pageerror:', (e as Error).message));
  await page.goto(origin);
  await page.waitForFunction(() => document.getElementById('status')?.textContent === 'ready', { timeout: 60_000 });
  return page;
};
type Dps = Record<string, (...a: never[]) => Promise<unknown>>;
const ev = <T>(page: Page, fn: string, ...args: unknown[]) =>
  page.evaluate((f, a) => ((globalThis as unknown as { dps: Dps }).dps[f] as (...x: unknown[]) => Promise<unknown>)(...a), fn, args) as Promise<T>;
const waitFor = async (cond: () => Promise<boolean>, what: string) => {
  for (let i = 0; i < 300; i++) if (await cond()) return;
  else await new Promise((r) => setTimeout(r, 50));
  throw new Error(`timeout waiting for ${what}`);
};
const results: string[] = [];
const pass = (name: string, detail: string) => {
  results.push(`PASS ${name}: ${detail}`);
  console.log(`PASS ${name}: ${detail}`);
};

let browser = await launch();
let page = await open(browser);
console.log(`chrome ${await browser.version()}, Web Locks: ${await ev<boolean>(page, 'locks')}`);

// 1. normal call
await ev(page, 'seed', 'A', 0);
await ev(page, 'call', 'A');
assert.deepEqual(await ev(page, 'state', 'A'), { privateCounter: 1 });
assert.equal(await ev(page, 'pending', 'A'), null);
pass('normal call', 'privateCounter 0 -> 1, no pending record');

// 2. page reload while the call waits for finalization
autoMine = false;
await ev(page, 'startCall', 'A', 'afterSend');
await waitFor(async () => mempool.size === 1 && (await ev(page, 'pending', 'A')) === 'sent', 'tx in mempool');
await page.reload();
await page.waitForFunction(() => document.getElementById('status')?.textContent === 'ready');
const before = await ev(page, 'state', 'A');
mine();
const k2 = await ev<string>(page, 'recover', 'A');
assert.equal(k2, 'applied');
assert.deepEqual(await ev(page, 'state', 'A'), { privateCounter: 2 });
pass('reload during pending call', `after reload state=${JSON.stringify(before)} pending=sent; recover=${k2}; state={"privateCounter":2}`);

// 3. reload after journaling, before the node got it (connection never made it)
await ev(page, 'startCall', 'A', 'beforeSend');
await waitFor(async () => (await ev(page, 'pending', 'A')) === 'sent', 'journal sent');
assert.equal(mempool.size, 0);
await page.reload();
await page.waitForFunction(() => document.getElementById('status')?.textContent === 'ready');
autoMine = true;
const k3 = await ev<string>(page, 'recover', 'A');
assert.equal(k3, 'applied');
assert.deepEqual(await ev(page, 'state', 'A'), { privateCounter: 3 });
pass('reload before send', `recover resubmitted the same bytes: ${k3}; state={"privateCounter":3}; blocks=${blocks.size}`);

// 4. browser process SIGKILLed right after submit, relaunched on the same profile
autoMine = false;
await ev(page, 'startCall', 'A', 'afterSend');
await waitFor(async () => mempool.size === 1 && (await ev(page, 'pending', 'A')) === 'sent', 'tx in mempool');
browser.process()!.kill('SIGKILL');
await new Promise((r) => setTimeout(r, 500));
mine();
browser = await launch();
page = await open(browser);
const k4 = await ev<string>(page, 'recover', 'A');
assert.equal(k4, 'applied');
assert.deepEqual(await ev(page, 'state', 'A'), { privateCounter: 4 });
pass('browser killed right after submit', `relaunched same profile, recover=${k4}; state={"privateCounter":4}`);

// 5. move to another browser profile, with a call in flight
await ev(page, 'startCall', 'A', 'afterSend');
await waitFor(async () => mempool.size === 1, 'tx in mempool');
const json = await ev<string>(page, 'exportJson', 'A', 'Tran$fer-Pa55word-Zq');
const other = await browser.createBrowserContext(); // separate storage, like another profile/device
const pageB = await other.newPage();
await pageB.goto(origin);
await pageB.waitForFunction(() => document.getElementById('status')?.textContent === 'ready');
const imported = await ev<{ imported: number }>(pageB, 'importJson', 'B', json, 'Tran$fer-Pa55word-Zq');
mine();
const k5 = await ev<string>(pageB, 'recover', 'B');
assert.equal(k5, 'applied');
assert.deepEqual(await ev(pageB, 'state', 'B'), { privateCounter: 5 });
autoMine = true;
await ev(pageB, 'call', 'B');
assert.deepEqual(await ev(pageB, 'state', 'B'), { privateCounter: 6 });
pass('move to another profile mid-call', `imported ${imported.imported} entries (${json.length} bytes JSON), recover=${k5}, next call -> 6`);

// 6. two tabs of the same profile call at once: Web Locks serialize them, no lost update.
// (Profile A's page from step 5 still holds the lock inside its hung call; closing the tab releases it.)
await page.close();
const tab1 = await open(browser);
const tab2 = await open(browser);
const b0 = blocks.size;
await Promise.all([ev(tab1, 'call', 'A'), ev(tab2, 'call', 'A')]);
assert.deepEqual(await ev(tab1, 'state', 'A'), { privateCounter: 7 });
assert.equal(blocks.size - b0, 2);
pass('two tabs at once', 'closed tab released its lock; first call recovered the step-5 call (->5), then both landed: 5 -> 7, no lost update');

console.log(`browser: ${results.length}/6 passed; node submits=${submits}, blocks=${blocks.size}`);
await browser.close();
server.close();
process.exit(0);
