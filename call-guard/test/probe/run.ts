// C1 probe driver (scratch). Real Chromium, fake indexer that lands a submitted tx LANDING_MS later.
//   node test/probe/run.ts mem     -> question (1): in-memory private state + call-guard across a reload
//   node test/probe/run.ts level   -> question (2): official Level provider in Chromium: reload, kill, two tabs, + guard
import http from 'node:http';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { bundle } from '../browser-devnet/build.ts';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js');

const MODE = process.argv[2] ?? 'mem';
const here = path.dirname(new URL(import.meta.url).pathname);
const T0 = Date.now();
const log = (...a: unknown[]) => console.log(`${((Date.now() - T0) / 1000).toFixed(1).padStart(6)}s`, ...a);
const b = await bundle(path.join(here, 'page.ts'));
const LANDING_MS = 1500;
const landed = new Map<string, number>();
let height = 100;
const GENESIS = 'ab'.repeat(32);
const server = http.createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  const u = new URL(req.url!, 'http://x');
  if (u.pathname === '/') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><title>probe</title><script type="module" src="/loader.js"></script>'); }
  if (u.pathname === '/favicon.ico') { res.statusCode = 204; return res.end(); }
  if (u.pathname === '/loader.js') { res.setHeader('content-type', 'text/javascript'); return res.end(b.loader); }
  if (u.pathname === '/page.js') { res.setHeader('content-type', 'text/javascript'); return res.end(b.js); }
  if (u.pathname.startsWith('/wasm/') && b.wasm.has(u.pathname.slice(6))) { res.setHeader('content-type', 'application/wasm'); return fs.createReadStream(b.wasm.get(u.pathname.slice(6))!).pipe(res); }
  if (u.pathname === '/submit') { const { id } = JSON.parse(body); setTimeout(() => landed.set(id, ++height), LANDING_MS); return res.end('{}'); }
  if (u.pathname === '/graphql') {
    const { query, variables } = JSON.parse(body);
    res.setHeader('content-type', 'application/json');
    if (/^\s*\{\s*block\(offset: \{ height: 0 \}\)/.test(query)) return res.end(JSON.stringify({ data: { block: { hash: GENESIS } } }));
    const hash = (h: number) => h.toString(16).padStart(64, '0');
    if (/^\s*\{\s*block\s*\{/.test(query)) return res.end(JSON.stringify({ data: { block: { height, timestamp: Date.now(), hash: hash(height) } } }));
    const data: any = { head: { height }, at: { hash: hash(Number(/offset: \{ height: (\d+) \}/.exec(query)?.[1] ?? height)) }, g: { hash: GENESIS } };
    for (const [k, id] of Object.entries(variables ?? {})) { const h = landed.get(id as string); data[`t${k.slice(1)}`] = h ? [{ block: { height: h }, transactionResult: { status: 'SUCCESS' } }] : []; }
    return res.end(JSON.stringify({ data }));
  }
  res.statusCode = 404; res.end();
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://localhost:${(server.address() as any).port}/`;

type B = { proc: ReturnType<typeof spawn>; browser: any; ctx: any; profile: string };
async function startBrowser(profile = mkdtempSync(path.join(tmpdir(), 'p0-prof-'))): Promise<B> {
  const proc = spawn(chromium.executablePath(), ['--headless=new', '--no-sandbox', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  process.on('exit', () => { try { proc.kill('SIGKILL'); } catch { /* gone */ } });
  const ws = await new Promise<string>((ok, bad) => { let err = ''; proc.stderr!.on('data', (d) => { err += d; const m = /DevTools listening on (ws:\S+)/.exec(err); if (m) ok(m[1]); }); proc.on('exit', () => bad(new Error('chromium exited: ' + err.slice(-300)))); });
  const browser = await chromium.connectOverCDP(ws);
  return { proc, browser, ctx: browser.contexts()[0], profile };
}
async function kill(x: B) { if (x.proc.exitCode === null) { const gone = new Promise((r) => x.proc.once('exit', r)); x.proc.kill('SIGKILL'); await gone; } }
async function done(x: B) { await kill(x); try { rmSync(x.profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* temp */ } }
const ready = (page: any) => new Promise<void>((r) => { const h = (m: any) => { if (m.text().includes('[page] ready')) { page.off('console', h); r(); } }; page.on('console', h); });
async function open(x: B, qs: string) {
  const page = await x.ctx.newPage();
  page.on('console', (m: any) => { const t = m.text(); if (/MIDNIGHT|error|Error/.test(t) && !t.startsWith('[page]')) log('   [console]', t.split('\n')[0].slice(0, 160)); });
  const r = ready(page); await page.goto(origin + '?' + qs); await r; return page;
}
async function reload(page: any) { const r = ready(page); await page.reload(); await r; }
const submitted = (page: any) => new Promise<void>((r) => { const h = (m: any) => { if (/event submitted/.test(m.text())) { page.off('console', h); r(); } }; page.on('console', h); });
const ev = (page: any, f: string, ...a: unknown[]) => page.evaluate(([f, a]: any) => { const path = f.split('.'); let o: any = (window as any).cg; for (const p of path.slice(0, -1)) o = o[p]; return o[path.at(-1)](...a); }, [f, a]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Cut after submit (tab reload before the tx lands), then run the DApp's restart path `init`, then reconcile. */
async function cutAfterSubmit(name: string, qs: string, init: 'none' | 'random' | 'fixed', opts: { reconcileBeforeLanding?: boolean; thenResolve?: 'store' } = {}) {
  log(`--- ${name}`);
  const x = await startBrowser();
  const page = await open(x, qs);
  log(`  start: init(${init === 'none' ? 'random' : init}) -> ${await ev(page, 'init', init === 'none' ? 'random' : init)}`);
  const sub = submitted(page); ev(page, 'call').catch(() => {}); await sub;
  log('  call(): event submitted -> reload the tab now (tx not landed yet)');
  await reload(page);
  log(`  after reload: store has ${await ev(page, 'state')}; journal [${await ev(page, 'pending')}]`);
  log(`  DApp restart path init(${init}) -> ${await ev(page, 'init', init)}`);
  if (opts.reconcileBeforeLanding) log(`  reconcile() before landing -> ${await ev(page, 'reconcile')}`);
  await sleep(LANDING_MS + 400);
  log(`  reconcile() after landing -> ${await ev(page, 'reconcile')}`);
  log(`  store now ${await ev(page, 'state')}; journal [${await ev(page, 'pending')}]`);
  if (opts.thenResolve) { log(`  resolve('${opts.thenResolve}') -> ${await ev(page, 'resolve', opts.thenResolve)}; store now ${await ev(page, 'state')}; journal [${await ev(page, 'pending')}]`); }
  await reload(page);
  log(`  one more plain reload: store has ${await ev(page, 'state')}`);
  await done(x);
}

if (MODE === 'mem') {
  log(`Q1: in-memory private state (bboard-ui style) + call-guard ${'browser entry'}; Chromium ${chromium.executablePath().split('/').slice(-3, -2)}`);
  await cutAfterSubmit('M1 cut after submit; restart path does nothing before reconcile', 'store=mem', 'none');
  await cutAfterSubmit('M2 cut after submit; restart path = bboard getPrivateState() (existing ?? NEW random secretKey)', 'store=mem', 'random', { thenResolve: 'store' });
  await cutAfterSubmit('M3 cut after submit; restart path = existing ?? FIXED initial state (equals the pre-call state)', 'store=mem', 'fixed');
  await cutAfterSubmit('M4 cut after submit; bboard restart; reconcile once before landing, again after', 'store=mem', 'random', { reconcileBeforeLanding: true });
  {
    log('--- M5 no cut: call stores normally, then a plain reload');
    const x = await startBrowser(); const page = await open(x, 'store=mem');
    log(`  init(random) -> ${await ev(page, 'init', 'random')}`);
    log(`  call() -> ${await ev(page, 'call')}; store ${await ev(page, 'state')}`);
    await reload(page);
    log(`  after reload: store ${await ev(page, 'state')}; journal [${await ev(page, 'pending')}]; reconcile() -> ${await ev(page, 'reconcile')}`);
    log(`  bboard restart init(random) -> ${await ev(page, 'init', 'random')}  (a different secretKey: the user is no longer the poster)`);
    await done(x);
  }
}

if (MODE === 'level') {
  log(`Q2: @midnightntwrk/midnight-js-level-private-state-provider 6.0.0 in Chromium ${chromium.executablePath().split('/').slice(-3, -2)} (bundled for browser: level -> browser-level/IndexedDB)`);
  {
    log('--- L1 reload and whole-browser SIGKILL, same profile');
    let x = await startBrowser(); let page = await open(x, 'store=level&db=L1');
    log(`  set(a, votes 5) -> ${JSON.stringify(await ev(page, 'raw.set', 'a', 5))}  (first op: PBKDF2 600k key derivation)`);
    log(`  set(a, votes 6) -> ${JSON.stringify(await ev(page, 'raw.set', 'a', 6))}  (cached key)`);
    log(`  get(a) -> ${JSON.stringify(await ev(page, 'raw.get', 'a'))}`);
    await reload(page);
    log(`  after reload get(a) -> ${JSON.stringify(await ev(page, 'raw.get', 'a'))}  (cold key again)`);
    log(`  get(a) again -> ${JSON.stringify(await ev(page, 'raw.get', 'a'))}`);
    const profile = x.profile; await kill(x); x = await startBrowser(profile); page = await open(x, 'store=level&db=L1');
    log(`  after SIGKILL + restart get(a) -> ${JSON.stringify(await ev(page, 'raw.get', 'a'))}`);
    log(`  exportPrivateStates() -> ${JSON.stringify(await ev(page, 'raw.exportStates'))}`);
    await done(x);
  }
  {
    log('--- L2 two tabs, sequential: write in one, read in the other');
    const x = await startBrowser(); const [p1, p2] = [await open(x, 'store=level&db=L2'), await open(x, 'store=level&db=L2')];
    log(`  tab1 set(a, 1) ${JSON.stringify(await ev(p1, 'raw.set', 'a', 1))}; tab2 get(a) -> ${JSON.stringify(await ev(p2, 'raw.get', 'a'))}`);
    log(`  tab2 set(a, 2) ${JSON.stringify(await ev(p2, 'raw.set', 'a', 2))}; tab1 get(a) -> ${JSON.stringify(await ev(p1, 'raw.get', 'a'))}`);
    await done(x);
  }
  {
    log('--- L3 two tabs open a FRESH store at the same moment (first write in both): 10 rounds, new db name each');
    const x = await startBrowser(); const [p1, p2] = [await open(x, 'store=level&db=L3-0'), await open(x, 'store=level&db=L3-0')];
    let bad = 0;
    for (let i = 1; i <= 10; i++) {
      const db = `L3-${i}`; await Promise.all([ev(p1, 'raw.reopen', db), ev(p2, 'raw.reopen', db)]);
      const [w1, w2] = await Promise.all([ev(p1, 'raw.set', 'x', 1), ev(p2, 'raw.set', 'y', 2)]);
      await Promise.all([reload(p1), reload(p2)]); await Promise.all([ev(p1, 'raw.reopen', db), ev(p2, 'raw.reopen', db)]);
      const [r1, r2] = [await ev(p1, 'raw.get', 'x'), await ev(p1, 'raw.get', 'y')];
      const ok = w1.ok && w2.ok && r1.ok && r2.ok && /votes 1/.test(r1.value) && /votes 2/.test(r2.value);
      if (!ok) bad++;
      log(`  round ${i}: write tab1 ${w1.ok ? 'ok' : w1.error} / tab2 ${w2.ok ? 'ok' : w2.error}; after reload read x ${r1.ok ? r1.value : r1.error} / y ${r2.ok ? r2.value : r2.error} -> ${ok ? 'OK' : 'LOST/UNREADABLE'}`);
    }
    log(`  L3 summary: ${bad}/10 rounds lost or unreadable`);
    await done(x);
  }
  {
    log('--- L3b same race, tab2 starts d ms after tab1; SAME id in both tabs (two bboard tabs joining one contract) vs DIFFERENT ids; 5 rounds each');
    const x = await startBrowser(); const [p1, p2] = [await open(x, 'store=level&db=L3b-0'), await open(x, 'store=level&db=L3b-0')];
    for (const d of [0, 50, 100, 200, 400, 800]) {
      let bad = 0; const errs = new Set<string>();
      for (let i = 1; i <= 5; i++) {
        const db = `L3b-${d}-${i}`; await Promise.all([ev(p1, 'raw.reopen', db), ev(p2, 'raw.reopen', db)]);
        const [w1, w2] = await Promise.all([ev(p1, 'raw.set', 'a', 1), sleep(d).then(() => ev(p2, 'raw.set', 'a', 2))]);
        await Promise.all([reload(p1), reload(p2)]); await Promise.all([ev(p1, 'raw.reopen', db), ev(p2, 'raw.reopen', db)]);
        const r = await ev(p1, 'raw.get', 'a');
        if (!(w1.ok && w2.ok && r.ok)) { bad++; errs.add(r.ok ? (w1.error ?? w2.error) : r.error.slice(0, 90)); }
      }
      // Same with DIFFERENT ids (x in tab1, y in tab2): the window of the salt race.
      let badD = 0;
      for (let i = 1; i <= 5; i++) {
        const db = `L3c-${d}-${i}`; await Promise.all([ev(p1, 'raw.reopen', db), ev(p2, 'raw.reopen', db)]);
        await Promise.all([ev(p1, 'raw.set', 'x', 1), sleep(d).then(() => ev(p2, 'raw.set', 'y', 2))]);
        await Promise.all([reload(p1), reload(p2)]); await Promise.all([ev(p1, 'raw.reopen', db), ev(p2, 'raw.reopen', db)]);
        const [r1, r2] = [await ev(p1, 'raw.get', 'x'), await ev(p1, 'raw.get', 'y')];
        if (!(r1.ok && r2.ok)) badD++;
      }
      log(`  delay ${String(d).padStart(3)} ms: same id ${bad}/5 unreadable${errs.size ? ' (' + [...errs].join('; ') + ')' : ''}; different ids ${badD}/5 rounds with one record unreadable`);
    }
    await done(x);
  }
  {
    log('--- L4 two tabs read-modify-write the same id at once (bare store, no lock), 50 bumps each, 5 rounds');
    const x = await startBrowser(); const [p1, p2] = [await open(x, 'store=level&db=L4'), await open(x, 'store=level&db=L4')];
    for (let i = 1; i <= 5; i++) {
      await ev(p1, 'raw.set', 'a', 0);
      const [e1, e2] = await Promise.all([ev(p1, 'raw.bump', 'a', 50), ev(p2, 'raw.bump', 'a', 50)]);
      log(`  round ${i}: errors tab1 ${e1.length} tab2 ${e2.length}${e1[0] ? ' e.g. ' + e1[0] : ''}; final get(a) -> ${(await ev(p1, 'raw.get', 'a')).value}  (100 if no update was lost)`);
    }
    await done(x);
  }
  await cutAfterSubmit('L5 call-guard over the Level store: cut after submit (reload); restart path does nothing; reconcile', 'store=level&db=L5', 'none');
  {
    log('--- L6 call-guard over Level, two tabs call at once (Web Locks), then reload both');
    const x = await startBrowser(); const [p1, p2] = [await open(x, 'store=level&db=L6'), await open(x, 'store=level&db=L6')];
    log(`  init(random) ${await ev(p1, 'init', 'random')}`);
    const [r1, r2] = await Promise.all([ev(p1, 'call'), ev(p2, 'call')]);
    await reload(p2);
    log(`  tab1 ${r1} / tab2 ${r2}; after reload tab2 reads ${await ev(p2, 'state')}`);
    await done(x);
  }
}
server.close();
log('end');
process.exit(0);
