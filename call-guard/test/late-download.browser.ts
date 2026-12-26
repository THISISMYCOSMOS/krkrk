// F7 (docs/status/not-done.ts M5, M6): a backup file saved by hand. The saveFile() of docs/START.en.md, as it is, in a real browser:
//   1. does the browser still save the file when the page asks for it long after the click, without another one? And a second and third file?
//   2. a deployment whose file has to be saved first (I205) and a person who is slow: how many presses, does it go, and how much of its time is left?
//   node test/late-download.browser.ts [--waits 0,1,6,30,90] [--slow 5,120,280] [--log test/logs/late-download.txt]      in Firefox: test/firefox/driver.cjs
import http from 'node:http';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { bundle } from './browser-devnet/build.ts';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js');
const here = path.dirname(new URL(import.meta.url).pathname), args = process.argv.slice(2), opt = (n: string, d: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const T0 = Date.now(), out: string[] = [], LOG = opt('--log', ''), log = (s: string) => { const l = `${((Date.now() - T0) / 1000).toFixed(1).padStart(6)}s ${s}`; console.log(l); out.push(l); }, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const list = (n: string, d: string) => opt(n, d).split(',').filter(Boolean).map(Number), root = fs.mkdtempSync(path.join(tmpdir(), 'cg-late-'));
const save = [...fs.readFileSync(path.join(here, '../docs/START.en.md'), 'utf8').matchAll(/```ts\n([\s\S]*?)```/g)].map((m) => m[1]).find((c) => c.includes('function saveFile'))!;
fs.writeFileSync(path.join(root, 'page.ts'), `const codeBox: any = document.createElement('div');\n${save}\n(globalThis as any).saveFile = saveFile;\nconst b = document.createElement('button'); b.id = 'go'; b.textContent = 'go'; document.body.append(b);
b.onclick = async () => { const w = (globalThis as any).wait as number[]; for (const [i, ms] of w.entries()) { await new Promise((r) => setTimeout(r, ms)); saveFile(new File(['x'.repeat(100)], \`f\${i}.cgbackup\`, { type: 'application/octet-stream' })); } };\n${process.env.SHOW ?? ''}`);
const b = await bundle(path.join(root, 'page.ts')), app = await bundle(path.join(here, 'backup-first.page.ts')), handed: { ttl?: number; at: number }[] = []; let height = 100; const landed = new Map<string, number>(), made = new Set<string>();
const server = http.createServer(async (q, r) => { let body = ''; for await (const c of q) body += c; const u = new URL(q.url!, 'http://x'), x = u.pathname.startsWith('/app') ? app : b, p = u.pathname.replace(/^\/app/, '') || '/'; r.setHeader('cache-control', 'no-store');
  if (p === '/') { r.setHeader('content-type', 'text/html'); return r.end(`<!doctype html><title>t</title><body></body><script type="module">import '${x === app ? '/app' : ''}/loader.js'</script>`); }
  if (p === '/loader.js') { r.setHeader('content-type', 'text/javascript'); return r.end(x === app ? x.loader.replaceAll('/page.js', '/app/page.js').replaceAll('/wasm/', '/app/wasm/') : x.loader); } if (p === '/page.js') { r.setHeader('content-type', 'text/javascript'); return r.end(x.js); }
  if (p.startsWith('/wasm/') && x.wasm.has(p.slice(6))) { r.setHeader('content-type', 'application/wasm'); return fs.createReadStream(x.wasm.get(p.slice(6))!).pipe(r); }
  if (p === '/submit') { const t = JSON.parse(body); handed.push({ at: Date.now() }); landed.set(t.id, ++height); if (t.address) made.add(t.address); return r.end('{}'); }
  if (p === '/contract') return r.end(JSON.stringify(made.has(JSON.parse(body))));
  if (p === '/graphql') { const { query, variables } = JSON.parse(body), data: any = {}, hash = (h: number) => (h === 0 ? 'ab' : h === 1 ? 'b1' : h.toString(16).padStart(2, '0').slice(-2)).repeat(32); for (const m of query.matchAll(/(?:(\w+)\s*:\s*)?block\s*(?:\(offset: \{ height: (\d+) \}\))?\s*\{/g)) { const h = m[2] === undefined ? height : Number(m[2]); data[m[1] ?? 'block'] = { height: h, hash: hash(h), timestamp: h === 1 ? 1_700_000_000_000 : Date.now() }; } for (const [k, id] of Object.entries(variables ?? {})) { const h = landed.get(id as string); data[`t${k.slice(1)}`] = h ? [{ block: { height: h }, transactionResult: { status: 'SUCCESS' } }] : []; } r.setHeader('content-type', 'application/json'); return r.end(JSON.stringify({ data })); }
  r.statusCode = 404; r.end(); });
await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r())); const origin = `http://localhost:${(server.address() as any).port}`;
const proc = spawn(chromium.executablePath(), ['--headless=new', '--no-sandbox', `--user-data-dir=${path.join(root, 'profile')}`, '--remote-debugging-port=0', '--disable-background-networking', '--disable-component-update', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] }); process.on('exit', () => proc.kill('SIGKILL'));
const ws = await new Promise<string>((ok) => { let e = ''; proc.stderr!.on('data', (d) => { e += d; const m = /DevTools listening on (ws:\S+)/.exec(e); if (m) ok(m[1]); }); }), browser = await chromium.connectOverCDP(ws), ctx = browser.contexts()[0];
log(`${browser.version()}${process.env.PLAYWRIGHT_PATH?.includes('firefox') ? '' : ' (Chromium)'}, headless; the window of a browser's own permission question is not seen here`);
const open = async (at: string) => { const p = await ctx.newPage(), got: { name: string; at: number; ok: string }[] = []; p.on('download', async (d: any) => { const g = { name: d.suggestedFilename(), at: Date.now(), ok: '...' }; got.push(g); try { const f = path.join(root, `${got.length}-${g.at}`); await d.saveAs(f); g.ok = `${fs.statSync(f).size} bytes`; } catch (e: any) { g.ok = e.message.slice(0, 60); } }); p.on('pageerror', (e: Error) => log(`   [pageerror] ${e.message.slice(0, 200)}`)); await p.goto(origin + at); return { p, got }; };
for (const w of list('--waits', '0,1,6,30,90')) { const { p, got } = await open('/'); await p.evaluate((ms: number) => { (window as any).wait = [ms]; }, w * 1000); await p.click('#go'); await sleep(w * 1000 + 2500); log(`1 one click, the file ${w} s later: ${got.length === 1 ? `saved (${got[0].ok})` : 'NOT saved'}`); await p.close(); }
{ const { p, got } = await open('/'); await p.evaluate(() => { (window as any).wait = [100, 6000, 6000]; }); await p.click('#go'); await sleep(15_000); log(`1 one click, three files 6 s apart: ${got.length} of 3 saved`); await p.close(); }
const setup = async (p: any) => p.evaluate(() => (window as any).t.setUp());
for (const s of list('--slow', '5,120,280')) { // a new device each time; the person saves the file whenever it is asked for and presses again whenever told that nothing was sent
  const { p } = await open(`/app?place=hand&n=${s}`); await p.evaluate(async () => { for (const d of await indexedDB.databases()) indexedDB.deleteDatabase(d.name!); }); await p.reload(); await p.waitForFunction(() => (window as any).t?.ready, undefined, { timeout: 60_000 });
  const n = handed.length, did: string[] = []; let from = 0, d: any = null;
  for (let i = 0; i < 4 && !d?.ok; i++) {
    from = Date.now(); did.push('deploy'); const asked = await p.evaluate(() => { const w = window as any; w.DR = null; const n = w.t.needs().length; w.t.deploy().then((r: any) => { w.DR = r; }); return n; });
    await p.waitForFunction((n: number) => (window as any).DR || (window as any).t.needs().length > n, asked, { timeout: 60_000 }); await sleep(300); d = await p.evaluate(() => (window as any).DR); if (d?.ok) break;
    if (!d) await sleep(s * 1000); const r = await setup(p); did.push(d ? `file (told first: ${d.code})` : `file (the deployment waited ${s} s for it)`); if (!r.ok) did.push(`!${r.code}`);
    if (!d) { await p.waitForFunction(() => (window as any).DR, undefined, { timeout: 60_000 }).catch(() => {}); d = await p.evaluate(() => (window as any).DR); if (d && !d.ok) did.push(`-> ${d.status}/${d.code}`); }
  }
  log(`2 a deployment, a person who takes ${s} s: ${did.join(', ')}; ${d?.ok ? 'done' : `${d?.status}/${d?.code}`}, handed over ${handed.length - n} time(s)${handed.length > n ? `, ${Math.round(600 - (handed.at(-1)!.at - from) / 1000)} s of its 600 s left` : ''}`); await p.close();
}
if (LOG) fs.writeFileSync(LOG, `${out.join('\n')}\n`); await browser.close().catch(() => {}); proc.kill('SIGKILL'); await sleep(300); fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(0);
