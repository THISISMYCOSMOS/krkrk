// V4 (COMPLETION-CRITERIA-V2 ①): call-guard's browser trials (test/browser/run.ts, copied; that file is the BR lane's
// and is not changed) run on top of the vault: the page (test/vault.v4-page.ts) is test/browser/page.ts with the
// private state store replaced by one vault per account over the official Level provider (browser-level). Trials 1–8
// are the B3 set that V4 counts ("8종"); 9–14 (A13) run too. The assertions are run.ts's, unchanged; each trial is
// wrapped so one failure does not hide the others. After every block a fresh tab checks the vault side: generation of
// each account's key = the writes made through the vault (V-I1/V-I2, meta() settles first), outside writes 0.
//   PLAYWRIGHT_PATH=/opt/node-tools/node_modules/playwright/index.js node test/vault.v4.ts
// Log: test/logs/vault-browser-v4.txt
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import fs from 'node:fs';
import { bundle } from './browser-devnet/build.ts';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js'); // preinstalled globally in CI images

const here = path.dirname(new URL(import.meta.url).pathname);
const b = await bundle(path.join(here, 'vault.v4-page.ts'));
process.setMaxListeners(0);
const procs: any[] = []; process.on('exit', () => { for (const p of procs) { try { p.kill('SIGKILL'); } catch { /* gone */ } } });
const LANDING_MS = 1500;
let slowMs = 0, gqlHits = 0; // case 8: a slow indexer keeps reconcile() in flight while the tab is reloaded
const landed = new Map<string, number>(); // id -> block height
const subs: { id: string; account: string }[] = []; // every submit, with the account the submitter submitted as
let height = 100;
const GENESIS = 'ab'.repeat(32);
const server = http.createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  if (req.url === '/') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><script type="module" src="/loader.js"></script>'); }
  if (req.url === '/favicon.ico') { res.statusCode = 204; return res.end(); }
  if (req.url === '/loader.js') { res.setHeader('content-type', 'text/javascript'); return res.end(b.loader); }
  if (req.url === '/page.js') { res.setHeader('content-type', 'text/javascript'); return res.end(b.js); }
  if (req.url!.startsWith('/wasm/') && b.wasm.has(req.url!.slice(6))) { res.setHeader('content-type', 'application/wasm'); return fs.createReadStream(b.wasm.get(req.url!.slice(6))!).pipe(res); }
  if (req.url === '/submit') { const { id, account } = JSON.parse(body); subs.push({ id, account: account ?? '' }); setTimeout(() => landed.set(id, ++height), LANDING_MS); return res.end('{}'); }
  if (req.url === '/graphql') {
    const { query, variables } = JSON.parse(body);
    gqlHits++; if (slowMs) await new Promise((r) => setTimeout(r, slowMs));
    res.setHeader('content-type', 'application/json');
    // Matches the two-request reader (src/chain/indexer.ts): R1 { block { height timestamp hash } }, R2 head/at/g + lookups.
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
const url = `http://localhost:${(server.address() as any).port}/`;

// Chromium we can SIGKILL: spawned by us with a persistent profile, driven over CDP.
async function startBrowser(profile: string) {
  const proc = spawn(chromium.executablePath(), ['--headless=new', '--no-sandbox', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  procs.push(proc);
  const ws = await new Promise<string>((ok, bad) => { let err = ''; proc.stderr.on('data', (d) => { err += d; const m = /DevTools listening on (ws:\S+)/.exec(err); if (m) ok(m[1]); }); proc.on('exit', () => bad(new Error('chromium exited: ' + err.slice(-300)))); });
  const browser = await chromium.connectOverCDP(ws);
  return { proc, browser, ctx: browser.contexts()[0] };
}
async function openPage(ctx: any) {
  const page = await ctx.newPage();
  const ready = new Promise<void>((r) => page.on('console', (m: any) => { if (m.text().includes('[page] ready')) r(); }));
  await page.goto(url); await ready;
  await page.evaluate(() => (window as any).cg.init());
  return page;
}
const submitted = (page: any) => new Promise<void>((r) => page.on('console', (m: any) => { if (/event submitted/.test(m.text())) r(); }));
const results: string[] = [];
const within = <T>(p: Promise<T>, ms = 3000) => Promise.race([p, new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))]);
// After every trial block (in stop, before the kill): a fresh tab reads each account's vault meta for the trial key
// (meta() settles first, 1.2.5) and compares it with the page's write counters. Every write in these trials goes through
// the vault, so V-I1/V-I2 here mean: generation = init + guard + app writes exactly, and no outside write was detected.
const vaultLines: string[] = []; let vaultBad = 0;
// expect: the trial's known write count per account, used where the counter cannot be trusted (trial 4: Chromium
// commits localStorage to disk lazily, so a SIGKILL drops the counter's last bump while the vault's IndexedDB write
// survives; the line shows both).
async function vaultCheck(ctx: any, expect?: Record<string, number>) {
  const page = await ctx.newPage();
  const ready = new Promise<void>((r) => page.on('console', (m: any) => { if (m.text().includes('[page] ready')) r(); }));
  await page.goto(url); await ready;                 // no cg.init(): the check adds no write
  const parts: string[] = [];
  for (const a of [undefined, 'A', 'B']) {
    const m = await page.evaluate((a: any) => (window as any).cg.vaultMeta(a), a);
    const w = await page.evaluate((a: any) => (window as any).cg.writes(a), a);
    const writes = w.init + w.guard + w.app; const gen = m?.generation ?? 0; const want = expect?.[a ?? '-'] ?? writes;
    const good = gen === want && (m?.outsideWrites ?? 0) === 0;
    if (!good) vaultBad++;
    parts.push(`${a ?? '-'} gen ${gen}/${expect ? `expected ${want} (counter ${writes})` : `writes ${writes}`}${m?.outsideWrites ? ` outside ${m.outsideWrites}` : ''}${good ? '' : ' <- MISMATCH'}`);
  }
  await page.close();
  return parts.join(', ');
}
let block = '?', stops = 0;
async function stop(b: Awaited<ReturnType<typeof startBrowser>>, profile: string, expect?: Record<string, number>) {
  const label = block + (++stops > 1 ? `.${stops}` : '');
  try { vaultLines.push(`  vault after ${label}: ${await vaultCheck(b.ctx, expect)}`); } catch (e) { vaultBad++; vaultLines.push(`  vault after ${label}: check failed ${(e as Error).message.slice(0, 160)}`); }
  const gone = new Promise((r) => (b.proc.exitCode !== null ? r(0) : b.proc.once('exit', r)));
  b.proc.kill('SIGKILL'); await gone;
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* temp dir; leave it */ }
}

async function trial0(name: string, cut: (b: Awaited<ReturnType<typeof startBrowser>>, page: any) => Promise<Awaited<ReturnType<typeof startBrowser>>>) {
  const profile = mkdtempSync(path.join(tmpdir(), 'cg-prof-'));
  let b = await startBrowser(profile);
  let page = await openPage(b.ctx);
  assert.equal(await page.evaluate(() => (window as any).cg.votes()), '0');
  const sub = submitted(page);
  page.evaluate(() => (window as any).cg.call()).catch(() => {});
  await sub;                                       // tx handed over, not landed yet (LANDING_MS)
  b = await cut(b, page);
  await new Promise((r) => setTimeout(r, LANDING_MS + 300)); // the chain moves on while the tab is gone
  const p2 = await openPage(b.ctx);
  const before = await p2.evaluate(() => (window as any).cg.pending());
  const rec = await p2.evaluate(() => (window as any).cg.reconcile());
  const votes = await p2.evaluate(() => (window as any).cg.votes());
  const line = `${name}: journal after restart [${before}] -> reconcile ${rec || '(nothing)'} -> votes ${votes}`;
  console.log(line); results.push(line);
  assert.equal(votes, '1', name); assert.equal(await p2.evaluate(() => (window as any).cg.pending()), '');
  await stop(b, profile, { '-': 2, A: 0, B: 0 }); // init { votes: 0 } + the one store by reconcile
}

const failures: string[] = [];
const okLabels = new Set<string>();
async function T(label: string, fn: () => Promise<void>) {
  block = label; stops = 0;
  try { await fn(); okLabels.add(label); } catch (e) { const l = `FAIL trial ${label}: ${String((e as Error)?.stack ?? e).split('\n').slice(0, 3).join(' | ').slice(0, 400)}`; console.log(l); results.push(l); failures.push(label); }
}
const trial = (name: string, cut: Parameters<typeof trial0>[1]) => T(name.split(' ')[0], () => trial0(name, cut));
await trial('1 normal tab close', async (b, page) => { await page.close(); return b; });
await trial('2 reload', async (b, page) => { await page.reload(); await page.close(); return b; });
await trial('3 renderer crash', async (b, page) => {
  const crashed = new Promise((r) => page.once('crash', r));
  const cdp = await b.ctx.newCDPSession(page); within(cdp.send('Page.crash').catch(() => {}));
  await within(crashed, 5000); return b;
});
await trial('4 whole browser SIGKILL, same profile', async (b, _page) => {
  const profile = (b.proc.spawnargs.find((a) => a.startsWith('--user-data-dir=')) as string).split('=')[1];
  b.proc.kill('SIGKILL'); await new Promise((r) => b.proc.once('exit', r));
  return startBrowser(profile);
});

// Two tabs, same private state, at the same time: one call runs, the other is refused (busy); no lost update.
await T('5-6', async () => {
  const profile = mkdtempSync(path.join(tmpdir(), 'cg-prof-'));
  const b = await startBrowser(profile);
  const [p1, p2] = [await openPage(b.ctx), await openPage(b.ctx)];
  const [r1, r2] = await Promise.all([p1.evaluate(() => (window as any).cg.call()), p2.evaluate(() => (window as any).cg.call())]);
  const votes = await p1.evaluate(() => (window as any).cg.votes());
  const line = `5 two tabs at once: [${r1}] [${r2}] -> votes ${votes}`; console.log(line); results.push(line);
  assert.deepEqual([r1, r2].sort(), ['busy', 'stored:SucceedEntirely']); assert.equal(votes, '1');
  // While tab 1's call waits for its block, tab 2's reconcile is not locked out (I49: 'pending', was 'busy') and does not send
  // its bytes again (session restore case).
  const before = subs.length; const sub = submitted(p1); const call = p1.evaluate(() => (window as any).cg.call()); await sub;
  const rec = await p2.evaluate(() => (window as any).cg.reconcile());
  assert.equal(await call, 'stored:SucceedEntirely'); assert.equal(await p1.evaluate(() => (window as any).cg.votes()), '2');
  const line2 = `6 reconcile in tab 2 during tab 1's call: ${rec} -> tab 1 still stores, votes 2`; console.log(line2); results.push(line2);
  assert.equal(rec, 'pending'); assert.equal(subs.length - before, 1, 'handed over once');
  await stop(b, profile);
});
// 7 (I27): two accounts in one browser profile share the journal (same IndexedDB name and password). Account A's tab
// is closed right after submit; the user comes back on account B: B's reconcile must leave A's entry alone (foreign) and
// B's private state untouched. Back on account A, the entry is stored into A's state.
await T('7', async () => {
  const profile = mkdtempSync(path.join(tmpdir(), 'cg-prof-'));
  const b = await startBrowser(profile);
  const p1 = await openPage(b.ctx); await p1.evaluate(() => (window as any).cg.account('A'));
  const sub = submitted(p1); p1.evaluate(() => (window as any).cg.call()).catch(() => {}); await sub; await p1.close();
  await new Promise((r) => setTimeout(r, LANDING_MS + 300));
  const p2 = await openPage(b.ctx); await p2.evaluate(() => (window as any).cg.account('B'));
  const pend = await p2.evaluate(() => (window as any).cg.pending());
  const recB = await p2.evaluate(() => (window as any).cg.reconcile());
  const votesB = await p2.evaluate(() => (window as any).cg.votes());
  const leftB = await p2.evaluate(() => (window as any).cg.pending());
  await p2.evaluate(() => (window as any).cg.account('A'));
  const recA = await p2.evaluate(() => (window as any).cg.reconcile());
  const votesA = await p2.evaluate(() => (window as any).cg.votes());
  await p2.evaluate(() => (window as any).cg.account('B')); const votesB2 = await p2.evaluate(() => (window as any).cg.votes());
  const line = `7 two accounts, one profile: A's tab closed after submit [${pend}] -> on B reconcile ${recB}, B votes ${votesB}, journal [${leftB}] -> on A reconcile ${recA}, A votes ${votesA}, B votes ${votesB2}`;
  console.log(line); results.push(line);
  assert.equal(pend, 'submitted@A'); assert.equal(recB, 'foreign'); assert.equal(votesB, '0'); assert.equal(leftB, 'submitted@A');
  assert.equal(recA, 'stored'); assert.equal(votesA, '1'); assert.equal(votesB2, '0'); assert.equal(await p2.evaluate(() => (window as any).cg.pending()), '');
  await stop(b, profile);
});

// 8 (Fable triage fix 5): cut again during recovery. The tab is reloaded right after submit, then three times in a row
// while reconcile() is still waiting for the (slow) indexer. The final reconcile must store it: votes 1, journal empty.
await T('8', async () => {
  const profile = mkdtempSync(path.join(tmpdir(), 'cg-prof-'));
  const b = await startBrowser(profile);
  const page = await openPage(b.ctx);
  const reloadReady = async () => {
    const ready = new Promise<void>((r) => { const h = (m: any) => { if (m.text().includes('[page] ready')) { page.off('console', h); r(); } }; page.on('console', h); });
    await page.reload(); await ready; await page.evaluate(() => (window as any).cg.init());
  };
  const sub = submitted(page); page.evaluate(() => (window as any).cg.call()).catch(() => {}); await sub;
  await reloadReady();
  slowMs = 1500; const cuts: string[] = [];
  for (let i = 1; i <= 3; i++) {
    const before = gqlHits;
    const pend = await page.evaluate(() => (window as any).cg.pending());
    page.evaluate(() => (window as any).cg.reconcile()).catch(() => {});
    for (let w = 0; gqlHits === before && w < 150; w++) await new Promise((r) => setTimeout(r, 20));
    assert.ok(gqlHits > before, `reload ${i}: reconcile never reached the indexer`);
    cuts.push(`[${pend}] reload during reconcile`);
    await reloadReady();
  }
  slowMs = 0;
  await new Promise((r) => setTimeout(r, LANDING_MS + 300));
  const before = await page.evaluate(() => (window as any).cg.pending());
  const rec = await page.evaluate(() => (window as any).cg.reconcile());
  const votes = await page.evaluate(() => (window as any).cg.votes());
  const line = `8 reload after submit, then 3 reloads while reconcile runs: ${cuts.join(' -> ')} -> [${before}] reconcile ${rec} -> votes ${votes}`;
  console.log(line); results.push(line);
  assert.equal(rec, 'stored'); assert.equal(votes, '1'); assert.equal(await page.evaluate(() => (window as any).cg.pending()), '');
  await stop(b, profile);
});

// ---- A13: accounts (I28/I29) and stale decisions (I32) ----
// Assertions are on per-account stored values (votes), guard writes per account (init writes of an empty state are
// counted apart), the account each tx was submitted as, and journal counts; never on the 'stored' string alone.
const cg = (page: any, m: string, ...a: unknown[]) => page.evaluate(({ m, a }: any) => (window as any).cg[m](...a), { m, a });
const onConsole = (page: any, re: RegExp) => new Promise<void>((r) => { const h = (msg: any) => { if (re.test(msg.text())) { page.off('console', h); r(); } }; page.on('console', h); });
const landing = () => new Promise((r) => setTimeout(r, LANDING_MS + 300));
const fresh = async () => { const profile = mkdtempSync(path.join(tmpdir(), 'cg-prof-')); return { profile, b: await startBrowser(profile) }; };
const report = (line: string) => { console.log(line); results.push(line); };
const gw = async (page: any, a: string | null) => (await cg(page, 'writes', a)).guard as number;

// 9 same-account reconnect: A's tab closed right after submit, the app reconnects on A (pinned providers): stored once,
// a second reconcile finds nothing, the next call stores again. Every tx submitted as A.
await T('9', async () => {
  const { profile, b } = await fresh(); const mark = subs.length;
  const p1 = await openPage(b.ctx); await cg(p1, 'connect', 'A');
  const sub = submitted(p1); cg(p1, 'call').catch(() => {}); await sub; await p1.close(); await landing();
  const p2 = await openPage(b.ctx); await cg(p2, 'connect', 'A');
  const pend = await cg(p2, 'pending'); const rec = await cg(p2, 'reconcile'); const a1 = await cg(p2, 'votes', 'A');
  const rec2 = await cg(p2, 'reconcile'); const call = await cg(p2, 'call'); const a2 = await cg(p2, 'votes', 'A');
  const w = await cg(p2, 'writes', 'A'); const left = await cg(p2, 'pendingCount'); const by = subs.slice(mark).map((x) => x.account);
  report(`9 same-account reconnect: [${pend}] -> reconcile ${rec}, A ${a1} -> reconcile again '${rec2}' -> next call ${call}, A ${a2}; A writes init ${w.init} guard ${w.guard}; submitted as [${by}]; journal ${left}`);
  assert.equal(pend, 'submitted@A'); assert.equal(rec, 'stored'); assert.equal(a1, '1'); assert.equal(rec2, ''); assert.equal(a2, '2');
  assert.equal(w.init, 1); assert.equal(w.guard, 2); assert.equal(w.app, 0); assert.deepEqual(by, ['A', 'A']); assert.equal(left, 0);
  await stop(b, profile);
});

// 10 (I29) an entry journaled WITHOUT scope (no account) is opened on account B: B's scoped guard leaves it alone
// (foreign), writes nothing to B, and does not start a call beside it. A guard without scope on the store that made it
// stores it once.
await T('10', async () => {
  const { profile, b } = await fresh(); const mark = subs.length;
  const p1 = await openPage(b.ctx);                                   // unscoped guard, unscoped store
  const sub = submitted(p1); cg(p1, 'call').catch(() => {}); await sub; await p1.close(); await landing();
  const p2 = await openPage(b.ctx); await cg(p2, 'connect', 'B');
  const pend = await cg(p2, 'pending'); const recB = await cg(p2, 'reconcile'); const vB = await cg(p2, 'votes', 'B'); const wB = await gw(p2, 'B');
  const nB = await cg(p2, 'pendingCount'); const callB = await cg(p2, 'call'); const nSubs = subs.length - mark;
  const vB1 = await cg(p2, 'votes', 'B'); const wB1 = await gw(p2, 'B');
  const p3 = await openPage(b.ctx);                                   // the unscoped page again (no account)
  const rec = await cg(p3, 'reconcile'); const v = await cg(p3, 'votes', null); const w0 = await gw(p3, null); const left = await cg(p3, 'pendingCount');
  const rec2 = await cg(p3, 'reconcile'); const vB2 = await cg(p3, 'votes', 'B'); const wB2 = await gw(p3, 'B');
  report(`10 unscoped entry opened on B: [${pend}] -> B reconcile ${recB}, B ${vB} (guard writes ${wB}), journal ${nB}; B call ${callB}, submits ${nSubs} -> unscoped guard reconcile ${rec}, unscoped ${v} (guard writes ${w0}), journal ${left}, again '${rec2}'; B ${vB2} (guard writes ${wB2})`);
  assert.equal(pend, 'submitted'); assert.equal(recB, 'foreign'); assert.equal(vB, '0'); assert.equal(wB, 0); assert.equal(nB, 1);
  assert.equal(callB, 'busy'); assert.equal(nSubs, 1); assert.equal(vB1, '0'); assert.equal(wB1, 0);
  assert.equal(rec, 'stored'); assert.equal(v, '1'); assert.equal(w0, 1); assert.equal(left, 0); assert.equal(rec2, '');
  assert.equal(vB2, '0'); assert.equal(wB2, 0);
  await stop(b, profile);
});

// 11 (I28, pinned) A -> B in the same tab right after submit: the running call keeps its own (A-pinned) providers and
// stores into A; B is untouched; journal empty.
await T('11', async () => {
  const { profile, b } = await fresh(); const mark = subs.length;
  const p = await openPage(b.ctx); await cg(p, 'init', 'B'); await cg(p, 'connect', 'A');
  const sub = submitted(p); const call = cg(p, 'call'); await sub;
  await cg(p, 'connect', 'B');                                        // the app reconnects on B at once
  const r = await call; const vA = await cg(p, 'votes', 'A'); const vB = await cg(p, 'votes', 'B');
  const wA = await gw(p, 'A'); const wB = await gw(p, 'B'); const left = await cg(p, 'pendingCount'); const recB = await cg(p, 'reconcile');
  const by = subs.slice(mark).map((x) => x.account);
  report(`11 A->B right after submit (pinned providers): A's call ${r}; A ${vA} (guard writes ${wA}), B ${vB} (guard writes ${wB}); submitted as [${by}]; journal ${left}; B reconcile '${recB}'`);
  assert.equal(r, 'stored:SucceedEntirely'); assert.equal(vA, '1'); assert.equal(wA, 1); assert.equal(vB, '0'); assert.equal(wB, 0);
  assert.deepEqual(by, ['A']); assert.equal(left, 0); assert.equal(recB, '');
  await stop(b, profile);
});

// 12 (I28, follow.ts) the same switch with providers that follow the wallet's current account.
//   control: scope alone (no scopeNow) -> A's new state lands in B's store (A 0, B 1). This is the wrong result the
//   pinned providers (11) and scopeNow avoid; it shows the test can see it.
//   scopeNow -> foreign, nothing written to A or B, entry kept; back on A, reconcile stores it once.
await T('12a', async () => {
  const { profile, b } = await fresh();
  const p = await openPage(b.ctx); await cg(p, 'init', 'B'); await cg(p, 'follow', 'A', {});
  const sub = submitted(p); const call = cg(p, 'call'); await sub; await cg(p, 'wallet', 'B');
  const r = await call; const vA = await cg(p, 'votes', 'A'); const vB = await cg(p, 'votes', 'B'); const wA = await gw(p, 'A'); const wB = await gw(p, 'B');
  const left = await cg(p, 'pendingCount');
  report(`12 control, follow.ts without scopeNow, A->B after submit: ${r}; A ${vA} (guard writes ${wA}), B ${vB} (guard writes ${wB}); journal ${left}`);
  assert.equal(r, 'stored:SucceedEntirely'); assert.equal(vA, '0'); assert.equal(wA, 0); assert.equal(vB, '1'); assert.equal(wB, 1); assert.equal(left, 0);
  await stop(b, profile);
});
await T('12b', async () => {
  const { profile, b } = await fresh(); const mark = subs.length;
  const p = await openPage(b.ctx); await cg(p, 'init', 'B'); await cg(p, 'follow', 'A', { scopeNow: true });
  const sub = submitted(p); const call = cg(p, 'call'); await sub; await cg(p, 'wallet', 'B');
  const r = await call; const vA = await cg(p, 'votes', 'A'); const vB = await cg(p, 'votes', 'B'); const wA = await gw(p, 'A'); const wB = await gw(p, 'B');
  const pend = await cg(p, 'pending');
  await cg(p, 'wallet', 'A');
  const rec = await cg(p, 'reconcile'); const vA1 = await cg(p, 'votes', 'A'); const wA1 = await gw(p, 'A');
  const rec2 = await cg(p, 'reconcile'); const vB1 = await cg(p, 'votes', 'B'); const wB1 = await gw(p, 'B'); const left = await cg(p, 'pendingCount');
  const by = subs.slice(mark).map((x) => x.account);
  report(`12 follow.ts + scopeNow, A->B after submit: ${r}; A ${vA} (guard writes ${wA}), B ${vB} (guard writes ${wB}), journal [${pend}] -> back on A reconcile ${rec}, A ${vA1} (guard writes ${wA1}), again '${rec2}'; B ${vB1} (guard writes ${wB1}); submitted as [${by}]; journal ${left}`);
  assert.equal(r, 'notstored:foreign'); assert.equal(vA, '0'); assert.equal(wA, 0); assert.equal(vB, '0'); assert.equal(wB, 0); assert.equal(pend, 'submitted@A');
  assert.equal(rec, 'stored'); assert.equal(vA1, '1'); assert.equal(wA1, 1); assert.equal(rec2, ''); assert.equal(vB1, '0'); assert.equal(wB1, 0);
  assert.deepEqual(by, ['A']); assert.equal(left, 0);
  await stop(b, profile);
});

// 13 (I32) stale decisions. seen = { id, storedHash } from the reconcile() result each tab showed.
//   (a) tab 1 shows a conflict; tab 2 drops it and its next call conflicts again; tab 1's 'store' (and 'drop') ->
//       StaleDecisionError: stored value, guard writes and journal unchanged. A fresh decision in tab 1 then works.
//   (b) FABLE-81654d1 defect 1: while a conflict is shown, the stored state goes back to the call's starting value (a
//       backup restore); the old dialog's 'drop' -> StaleDecisionError (it would discard a landed candidate), and so is a
//       seen made up from the current values; reconcile() then stores the candidate.
await T('13a', async () => {
  const { profile, b } = await fresh();
  const p0 = await openPage(b.ctx); await cg(p0, 'connect', 'A');
  const sub = submitted(p0); cg(p0, 'call').catch(() => {}); await sub; await p0.close();
  const t2 = await openPage(b.ctx); await cg(t2, 'connect', 'A'); await cg(t2, 'setVotes', 'A', 99); await landing();
  const t1 = await openPage(b.ctx); await cg(t1, 'connect', 'A');
  const [s1] = await cg(t1, 'reconcileFull'); const [s2] = await cg(t2, 'reconcileFull');
  assert.equal(s1.outcome, 'conflict'); assert.equal(s2.outcome, 'conflict'); assert.equal(s1.id, s2.id); assert.ok(s1.storedHash && s1.id);
  const seen1 = { id: s1.id, storedHash: s1.storedHash };
  const drop2 = await cg(t2, 'resolve', s2.key, 'drop', { id: s2.id, storedHash: s2.storedHash }, { allowLanded: true });
  const vDrop = await cg(t2, 'votes', 'A'); const nDrop = await cg(t2, 'pendingCount');
  const sub2 = submitted(t2); const call2 = cg(t2, 'call'); await sub2; await cg(t2, 'setVotes', 'A', 55);
  const r2 = await call2;
  const before = { v: await cg(t1, 'votes', 'A'), w: await cg(t1, 'writes', 'A'), n: await cg(t1, 'pendingCount') };
  const store1 = await cg(t1, 'resolve', s1.key, 'store', seen1); const dropOld = await cg(t1, 'resolve', s1.key, 'drop', seen1);
  const after = { v: await cg(t1, 'votes', 'A'), w: await cg(t1, 'writes', 'A'), n: await cg(t1, 'pendingCount') };
  const [s3] = await cg(t1, 'reconcileFull');
  const store3 = await cg(t1, 'resolve', s3.key, 'store', { id: s3.id, storedHash: s3.storedHash });
  const v3 = await cg(t1, 'votes', 'A'); const n3 = await cg(t1, 'pendingCount');
  report(`13a stale decision across tabs: both tabs show conflict (A 99) -> tab 2 drop ${drop2}, A ${vDrop}, journal ${nDrop} -> tab 2 next call ${r2} (A ${before.v}, journal ${before.n}) -> tab 1 old 'store' ${store1}, old 'drop' ${dropOld}: A ${after.v}, guard writes ${before.w.guard}->${after.w.guard}, journal ${after.n} -> tab 1 fresh ${s3.outcome} 'store' ${store3}: A ${v3}, journal ${n3}`);
  assert.equal(drop2, 'ok:removed'); assert.equal(vDrop, '99'); assert.equal(nDrop, 0);
  assert.equal(r2, 'notstored:conflict'); assert.equal(before.v, '55'); assert.equal(before.n, 1);
  assert.equal(store1, 'stale'); assert.equal(dropOld, 'stale'); assert.deepEqual(after, before);
  assert.equal(s3.outcome, 'conflict'); assert.notEqual(s3.id, s1.id); assert.equal(store3, 'ok:removed'); assert.equal(v3, '100'); assert.equal(n3, 0);
  await stop(b, profile);
});
await T('13b', async () => {
  const { profile, b } = await fresh();
  const p0 = await openPage(b.ctx); await cg(p0, 'connect', 'A');
  const sub = submitted(p0); cg(p0, 'call').catch(() => {}); await sub; await p0.close();
  const p = await openPage(b.ctx); await cg(p, 'connect', 'A'); await cg(p, 'setVotes', 'A', 99); await landing();
  const [s] = await cg(p, 'reconcileFull'); assert.equal(s.outcome, 'conflict');
  await cg(p, 'setVotes', 'A', 0);                                    // restored to the call's starting state meanwhile
  const w0 = await gw(p, 'A');
  const drop = await cg(p, 'resolve', s.key, 'drop', { id: s.id, storedHash: s.storedHash });
  const made = await cg(p, 'resolve', s.key, 'drop', { id: s.id, storedHash: await cg(p, 'hashOf', 'A') });
  const v0 = await cg(p, 'votes', 'A'); const n0 = await cg(p, 'pendingCount'); const w1 = await gw(p, 'A');
  const rec = await cg(p, 'reconcile'); const v1 = await cg(p, 'votes', 'A'); const n1 = await cg(p, 'pendingCount');
  report(`13b stale 'drop' after the stored state was restored (conflict shown at A 99, now A 0): old 'drop' ${drop}, made-up seen ${made}: A ${v0}, guard writes ${w0}->${w1}, journal ${n0} -> reconcile ${rec}, A ${v1}, journal ${n1}`);
  assert.equal(drop, 'stale'); assert.equal(made, 'stale'); assert.equal(v0, '0'); assert.equal(n0, 1); assert.equal(w1, w0);
  assert.equal(rec, 'stored'); assert.equal(v1, '1'); assert.equal(n1, 0);
  await stop(b, profile);
});

// 14 (I28-1b) the wallet switches A -> B while the tx is being proved (before the wallet submits).
//   follow.ts + scopeNow: not submitted (wasNotSent), no submit at all, nothing written to A or B, journal empty.
//   pinned providers: submitted as A, stored into A, B untouched.
//   control, A-pinned store but a submitter that follows the wallet, no scopeNow: built for A, submitted as B (the
//   other account pays) and stored into A. This is what scopeNow / a pinned submitter prevents.
const midProof = async (setup: (p: any) => Promise<void>) => {
  const { profile, b } = await fresh(); const mark = subs.length;
  const p = await openPage(b.ctx); await cg(p, 'init', 'B'); await setup(p); await cg(p, 'proveMs', 1500);
  const proving = onConsole(p, /\[page\] proving/); const call = cg(p, 'call'); await proving; await cg(p, 'wallet', 'B');
  const r = await call;
  const out = { r, A: await cg(p, 'votes', 'A'), B: await cg(p, 'votes', 'B'), wA: await gw(p, 'A'), wB: await gw(p, 'B'), by: subs.slice(mark).map((x) => x.account), n: await cg(p, 'pendingCount') };
  await stop(b, profile); return out;
};
await T('14', async () => {
  const g = await midProof((p) => cg(p, 'follow', 'A', { scopeNow: true }));
  const q = await midProof((p) => cg(p, 'connect', 'A'));
  const c = await midProof((p) => cg(p, 'follow', 'A', { store: 'pinned', submitter: 'follow' }));
  const fmt = (o: typeof g) => `${o.r}, A ${o.A} (guard writes ${o.wA}), B ${o.B} (guard writes ${o.wB}), submitted as [${o.by}], journal ${o.n}`;
  report(`14 A->B while proving: follow.ts + scopeNow: ${fmt(g)} | pinned: ${fmt(q)} | control (pinned store, following submitter, no scopeNow): ${fmt(c)}`);
  assert.equal(g.r, 'notsent'); assert.deepEqual(g.by, []); assert.equal(g.A, '0'); assert.equal(g.wA, 0); assert.equal(g.B, '0'); assert.equal(g.wB, 0); assert.equal(g.n, 0);
  assert.equal(q.r, 'stored:SucceedEntirely'); assert.deepEqual(q.by, ['A']); assert.equal(q.A, '1'); assert.equal(q.wA, 1); assert.equal(q.B, '0'); assert.equal(q.wB, 0); assert.equal(q.n, 0);
  assert.equal(c.r, 'stored:SucceedEntirely'); assert.deepEqual(c.by, ['B']); assert.equal(c.A, '1'); assert.equal(c.wA, 1); assert.equal(c.B, '0'); assert.equal(c.wB, 0); assert.equal(c.n, 0);
});
server.close();
const ok = (...ls: string[]) => ls.every((l) => okLabels.has(l));
const b3 = [ok('1'), ok('2'), ok('3'), ok('4'), ok('5-6'), ok('5-6'), ok('7'), ok('8')].filter(Boolean).length;       // trials 5 and 6 share one block
const all = b3 + [ok('9'), ok('10'), ok('11'), ok('12a', '12b'), ok('13a', '13b'), ok('14')].filter(Boolean).length;
const vsum = `vault meta after each block (V-I1/V-I2: generation = writes through the vault, outside writes 0): ${vaultLines.length - vaultBad}/${vaultLines.length} blocks`;
const summary = `V4: B3 set (trials 1–8) ${b3}/8 on the vault; all trials ${all}/14 (failed blocks: ${failures.length ? failures.join(', ') : 'none'}); ${vsum} (Chromium ${chromium.executablePath().split('/').slice(-3, -2)})`;
const bad = failures.length > 0 || vaultBad > 0;
console.log(vaultLines.join('\n')); console.log((bad ? 'FAIL ' : 'ok ') + summary);
writeFileSync(path.join(here, 'logs', 'vault-browser-v4.txt'), [...results, ...vaultLines, (bad ? 'FAIL ' : 'ok ') + summary].join('\n') + '\n');
process.exit(bad ? 1 : 0);
